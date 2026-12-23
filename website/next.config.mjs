// The whole screen is one plain HTML file (public/app.html). Show it at the home address.
// There is one app for everyone: the old /try address (on printed QR cards) opens the same app.
export default {
  async rewrites() {
    return [{ source: "/", destination: "/app.html" }, { source: "/m", destination: "/m.html" }];
  },
  async redirects() {
    return [{ source: "/try", destination: "/", permanent: false }];
  },
};
