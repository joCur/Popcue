// The browser tests build a page of their own to show film bands with the films they need.
module.exports = ({ config }) => ({
  ...config,
  extra: { ...config.extra, router: { root: process.env.ROUTER_ROOT } },
});
