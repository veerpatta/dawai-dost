// The whole screen is one plain HTML file (public/app.html). Show it at the home address.
export default {
  async rewrites() {
    return [{ source: "/", destination: "/app.html" }, { source: "/m", destination: "/m.html" }, { source: "/try", destination: "/app.html" }];
  },
};
