/* An address that only exists inside a private network (loopback, LAN, Docker gateway, carrier NAT): not a visitor's public address. */
const PRIVATE_IP =
  /^(?:::ffff:)?(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^(?:::1$|(?:0:){7}1$|f[cd][0-9a-f]{2}:|fe[89ab][0-9a-f]:)/i;

export const isPrivateIp = (ip: string) => PRIVATE_IP.test(ip);
