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
  const apiRequest = request(
    new URL(req.url, process.env.EXPO_PUBLIC_API_URL),
    { method: req.method, headers: req.headers },
    (apiResponse) => {
      res.writeHead(apiResponse.statusCode, apiResponse.headers);
      apiResponse.pipe(res);
    },
  );
  apiRequest.on("error", (error) => {
    console.error(`The API does not answer at ${process.env.EXPO_PUBLIC_API_URL}`, error);
    res.writeHead(502).end();
  });
  req.pipe(apiRequest);
};

module.exports = withNativeWind(config, { input: "./src/global.css" });
