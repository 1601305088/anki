/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}", // 确保这里覆盖了 src 下的所有文件
  ],
  theme: {
    extend: {
      animation: {
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glitch': 'glitch 1s linear infinite',
      },
      colors: {
        'cyber-black': '#050505',
        'cyber-red': '#ff003c',
        'cyber-blue': '#00f0ff',
        'cyber-gray': '#1a1a1a',
      }
    },
  },
  plugins: [],
};