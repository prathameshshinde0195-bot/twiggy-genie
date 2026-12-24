import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

const workspaceRoot = path.resolve(process.cwd(), '../..');
const isMonorepo = fs.existsSync(path.join(workspaceRoot, 'pnpm-workspace.yaml'));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(isMonorepo ? { outputFileTracingRoot: workspaceRoot } : {}),
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
