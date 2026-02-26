/** @type {import('next').NextConfig} */
const nextConfig = {
  // 👇 加入这一块配置
  experimental: {
    serverActions: {
      allowedOrigins: ['https://1096ed844ib05.vicp.fun', 'localhost:5000']
    }
  }
};

export default nextConfig;