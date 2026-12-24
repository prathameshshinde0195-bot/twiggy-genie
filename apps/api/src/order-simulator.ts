import { EventEmitter } from 'node:events';
import { prisma } from '@twiggy/database';
import { ORDER_STATUS_SEQUENCE, type OrderStatus } from '@twiggy/shared';

export interface OrderUpdateEvent {
  orderId: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  note: string;
  updatedAt: string;
}

class OrderSimulator extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  start(intervalMs: number): void {
    if (this.timer || intervalMs <= 0) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async advanceOrderOnce(orderId: string): Promise<OrderUpdateEvent | null> {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return null;
    const idx = ORDER_STATUS_SEQUENCE.indexOf(order.status as OrderStatus);
    if (idx === -1 || idx >= ORDER_STATUS_SEQUENCE.length - 1) return null;

    const nextStatus = ORDER_STATUS_SEQUENCE[idx + 1];
    const noteMap: Record<OrderStatus, string> = {
      PLACED: 'Order placed.',
      ACCEPTED: 'Restaurant accepted your order and started prep.',
      PREPARING: 'Chef is freshly preparing your dishes.',
      OUT_FOR_DELIVERY: 'Delivery partner picked up your order and is on the way.',
      DELIVERED: 'Order delivered! Enjoy your meal.',
      CANCELLED: 'Order cancelled.',
    };

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        ...(nextStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        statusHistory: {
          create: {
            status: nextStatus,
            note: noteMap[nextStatus],
          },
        },
      },
    });

    const evt: OrderUpdateEvent = {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      userId: updated.userId,
      status: nextStatus,
      note: noteMap[nextStatus],
      updatedAt: updated.updatedAt.toISOString(),
    };
    this.emit(`order:${updated.id}`, evt);
    this.emit('order:update', evt);
    return evt;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const cutoff = new Date(Date.now() - 18_000);
      const active = await prisma.order.findMany({
        where: {
          status: { in: ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY'] },
          updatedAt: { lte: cutoff },
        },
        select: { id: true },
        take: 20,
      });
      for (const row of active) {
        await this.advanceOrderOnce(row.id);
      }
    } catch {
      // ignore transient DB errors during background tick
    } finally {
      this.running = false;
    }
  }
}

export const orderSimulator = new OrderSimulator();
