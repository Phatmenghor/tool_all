import { expect, it } from "vitest";
import { isPrivateIp } from "../client-ip";

it("tells private network addresses from public ones", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.18.0.1",
    "192.168.65.1",
    "100.64.0.1",
    "::1",
    "0:0:0:0:0:0:0:1",
    "fd00::2",
    "::ffff:10.0.0.1",
  ])
    expect(isPrivateIp(ip), ip).toBe(true);
  for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "203.0.113.7", "2001:db8::42", "::ffff:8.8.8.8"])
    expect(isPrivateIp(ip), ip).toBe(false);
});
