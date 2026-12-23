const { request } = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// The web version calls the API at its own address. In production the API serves it, so while
// developing Metro has to pass these requests on.
config.server.enhanceMiddleware = (metroMiddleware) => (req, res, next) => {
  if (!req.url.startsWith("/api/")) {
    return metroMiddleware(req, res, next);
  }
  const url = new URL(req.url, process.env.EXPO_PUBLIC_API_URL);
  const headers = { ...req.headers, host: url.host };
  // The API refuses to sign anyone in from an address other than its own.
  if (req.headers.origin === `http://${req.headers.host}`) {
    headers.origin = url.origin;
  }
  const apiRequest = request(url, { method: req.method, headers }, (apiResponse) => {
    res.writeHead(apiResponse.statusCode, apiResponse.headers);
    apiResponse.pipe(res);
  });
  apiRequest.on("error", (error) => {
    console.error(`The API does not answer at ${process.env.EXPO_PUBLIC_API_URL}`, error);
    res.writeHead(502).end();
  });
  req.pipe(apiRequest);
};

// NativeWind makes everything smaller on phones than on the web unless both use the same base size.
module.exports = withNativeWind(config, { input: "./src/global.css", inlineRem: 16 });
