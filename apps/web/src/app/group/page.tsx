'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Users, Plus, ArrowRight } from 'lucide-react';
import { CITIES, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { GroupOrderView } from '@/lib/types';

export default function GroupOrdersPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [groups, setGroups] = useState<GroupOrderView[]>([]);
  const [name, setName] = useState('Team Lunch');
  const [city, setCity] = useState('Bengaluru');
  const [budgetLimit, setBudgetLimit] = useState(2000);
  const [joinCode, setJoinCode] = useState('');

  useEffect(() => {
    if (!user) return;
    setCity(user.profile.city);
    apiFetch<{ groupOrders: GroupOrderView[] }>('/api/group-orders')
      .then((d) => setGroups(d.groupOrders))
      .catch(() => {});
  }, [user]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const g = await apiFetch<GroupOrderView>('/api/group-orders', {
      method: 'POST',
      body: JSON.stringify({ name, city, budgetLimit: Number(budgetLimit) }),
    });
    router.push(`/group/${g.code}`);
  };

  const joinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim()) router.push(`/group/${joinCode.trim().toUpperCase()}`);
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
          <Users className="h-6 w-6 text-orange-600" /> Group Ordering
        </h1>
        <p className="text-sm text-stone-500">
          Share a link with friends — combined allergens &amp; diets are enforced across every participant!
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={create} className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="flex items-center gap-1.5 font-bold text-stone-900"><Plus className="h-4 w-4 text-orange-600" /> Create Group Order</h2>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-2 text-sm">
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="number" value={budgetLimit} onChange={(e) => setBudgetLimit(Number(e.target.value))} placeholder="Budget ₹" className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white hover:bg-orange-700">
            Create Shareable Group Link
          </button>
        </form>

        <form onSubmit={joinByCode} className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-bold text-stone-900">Join Existing Group</h2>
          <input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="Enter 8-char code (e.g. A1B2C3D4)" className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm uppercase" />
          <button type="submit" className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-bold text-white hover:bg-stone-800">
            Open Group Cart
          </button>
        </form>
      </div>

      <div className="space-y-3">
        <h3 className="font-bold text-stone-900">Your Group Orders</h3>
        {groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-500">
            No group orders yet. Create one above to get a shareable link!
          </div>
        ) : (
          groups.map((g) => (
            <Link key={g.id} href={`/group/${g.code}`} className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 hover:border-orange-300">
              <div>
                <div className="font-bold text-stone-900">{g.name} <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px]">{g.code}</span></div>
                <div className="text-xs text-stone-500">{g.city} · {g.members.length} participant(s) · {g.status}</div>
              </div>
              <ArrowRight className="h-4 w-4 text-orange-600" />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
