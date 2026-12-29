// One request of the site scanner. It lives apart from scan.js so it can be tested against a local server.
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { privateIp } from "./_rules.js";

// Resolves and validates at connect time, so a DNS answer that changes between the check in
// guard() and the actual request (DNS rebinding) still cannot reach an internal address.
export function safeLookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }).then((addrs) => {
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return cb(Object.assign(new Error("private address"), { code: "EPRIVATE" }));
    opts.all ? cb(null, addrs) : cb(null, addrs[0].address, addrs[0].family);
  }, cb);
}

export function request(url) {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(url, { lookup: safeLookup, timeout: 8000, headers: { "User-Agent": "CyberShield-Scanner/1.0 (passive header check)" } }, (res) => {
      res.resume(); // headers only: never read the body
      const headers = new Headers();
      for (const [k, v] of Object.entries(res.headers)) for (const x of [].concat(v)) headers.append(k, x);
      resolve({ status: res.statusCode, headers });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", reject);
  });
}
