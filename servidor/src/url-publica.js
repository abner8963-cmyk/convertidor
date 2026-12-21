// SPDX-License-Identifier: AGPL-3.0-or-later
// Revisa que una dirección apunte a un sitio público (lo usan el Worker y el Space).
import ipaddr from "ipaddr.js";
import { error } from "./comun.js";

export function esIpPublica(ip) {
  if (!ipaddr.isValid(ip)) return false;
  const direccion = ipaddr.process(ip);
  if (direccion.range() !== "unicast") return false;
  if (direccion.kind() === "ipv6") return direccion.match(ipaddr.parse("2000::"), 3)
    && !direccion.match(ipaddr.parse("2001::"), 23)
    && !direccion.match(ipaddr.parse("3fff::"), 20);
  return !direccion.match(ipaddr.parse("192.0.0.0"), 24)
    && !direccion.match(ipaddr.parse("198.18.0.0"), 15);
}

export function urlPublica(texto) {
  let url;
  try { url = new URL(texto); } catch { /* se rechaza abajo */ }
  const host = url?.hostname.replace(/^\[|\]$|\.$/g, "");
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port
      || (ipaddr.isValid(host) ? !esIpPublica(host)
        : !host.includes(".") || /(?:^|\.)(localhost|local|internal|home\.arpa|localdomain|test|invalid|onion)$/.test(host))) {
    error(400, "Usa una dirección pública http o https, sin un puerto especial.");
  }
  return url;
}
