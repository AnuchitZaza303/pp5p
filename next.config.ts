import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['mysql2', 'exceljs', 'bcryptjs'],
};

export default nextConfig;
