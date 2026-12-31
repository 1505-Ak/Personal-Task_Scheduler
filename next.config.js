/** @type {import('next').NextConfig} */
module.exports = {
  async rewrites() {
    return process.env.NODE_ENV === 'development'
      ? [{ source: '/api/:path*', destination: 'http://127.0.0.1:3001/api/:path*' }]
      : [];
  },
};
