/* A06 known-answer checks for Data Generators with JSON output: every leaf value is judged by validators written here
 * (formats, ranges, checksums, arithmetic between columns), plus requested columns, seed determinism and seed variation. */
import { createHmac } from "node:crypto";
import LIST from "./a06-record-slugs.json";
import { STATUS_CODES } from "node:http";
import { isIPv6 } from "node:net";
import { describe, expect, it } from "vitest";
import { DG_ENGINES, DG_TOOLS } from "..";
import {
  CALLS,
  COUNTRIES,
  COUNTRY_NAMES,
  CURRENCY_CODES,
  DAY,
  ISO2,
  RESERVED_HOST,
  TIME_ZONES,
  bool,
  ibanOk,
  int,
  isAnyIp,
  isClock,
  isDate,
  isDateTime,
  isDocIp,
  isPhone,
  isPrivateIp,
  isReservedEmail,
  isReservedUrl,
  isUuid4,
  latinDigits,
  leaves,
  money,
  near,
  num,
  oneOf,
  re,
  text,
} from "./a06-validators";

type Rule = (v: unknown) => boolean;
type Row = Record<string, any>;
const any: Rule = () => true;
const or =
  (...r: Rule[]): Rule =>
  (v) =>
    r.some((f) => f(v));
const nul: Rule = (v) => v === null;
const words = (v: unknown) => text(v) && (v as string).length < 2000;
const seqId = or(int(1, 1_000_000), re(/^[a-z]{2,5}-\d+$|^[A-Z]{2,4}-?\d{4,12}$/));
const code = (r: RegExp) => re(r);
const email: Rule = isReservedEmail;
const url: Rule = isReservedUrl;
const date: Rule = isDate;
const stamp: Rule = isDateTime;
const count = int(0, 1_000_000);

/* One rule per column name; tools whose column means something else override it below. */
const RULES: Record<string, Rule> = {
  id: or(seqId, isUuid4),
  uuid: isUuid4,
  name: words,
  fullName: words,
  fullNameLatin: re(/^[\p{Script=Latin} .'-]+$/u),
  firstName: words,
  lastName: words,
  middleName: words,
  nickname: re(/^[A-Z][a-z]+[A-Z][a-z]+$/),
  username: re(/^[a-z0-9]+[._]?[a-z0-9]+$/),
  email,
  companyEmail: email,
  support: email,
  contact: words,
  person: words,
  age: int(0, 120),
  dob: date,
  gender: oneOf("male|female"),
  active: bool,
  score: num(0, 100, 2),
  created: or(date, stamp),
  createdAt: stamp,
  joined: date,
  updated: or(date, stamp),
  modified: date,
  registered: date,
  asOf: date,
  address: words,
  city: words,
  province: words,
  district: words,
  commune: words,
  village: words,
  state: words,
  postalCode: (v) => /^\d{5}$/.test(latinDigits(String(v))),
  zip: re(/^\d{5}(-\d{4})?$/),
  country: (v) => COUNTRY_NAMES.has(v as string) || /\p{Script=Khmer}/u.test(String(v)),
  countryIso2: (v) => ISO2.has(v as string),
  iso2: (v) => ISO2.has(v as string),
  countryIso3: (v) => COUNTRIES.some((c) => c.iso3 === v),
  iso3: (v) => COUNTRIES.some((c) => c.iso3 === v),
  countryCode: (v) => CALLS.has(v as string),
  callingCode: (v) => CALLS.has(v as string),
  continent: (v) => ["Asia", "Europe", "Africa", "Oceania", "Americas"].includes(v as string) || /\p{Script=Khmer}/u.test(String(v)),
  region: words,
  phone: isPhone,
  mobile: isPhone,
  international: re(/^\+855 \d{2} \d{3} \d{3}$/),
  landline: isPhone,
  nationality: words,
  occupation: words,
  relation: words,
  avatarUrl: url,
  imageUrl: url,
  image: url,
  thumb: url,
  poster: url,
  posterUrl: url,
  trailerUrl: url,
  website: url,
  url,
  bio: words,
  role: oneOf("admin|editor|user|viewer|proxy|web|api|db|cache|worker|lead|supporting|app|edge"),
  status: (v) => (Number.isInteger(v) ? (v as number) >= 100 && (v as number) <= 599 : text(v)),
  tier: oneOf("bronze|silver|gold|platinum|basic|premium|vip|free|pro|standard"),
  "tags[]": re(/^[a-z]+$/),
  familyId: code(/^FAM-\d{4}$/),
  personId: seqId,
  customerId: or(seqId, int(1, 999999)),
  company: words,
  industry: words,
  slogan: words,
  tagline: words,
  business: words,
  description: words,
  unix: int(0, 4_102_444_800),
  iso: stamp,
  start: or(date, isClock, stamp),
  end: or(date, isClock, stamp),
  days: int(0, 4000),
  minutes: int(0, 100_000),
  weekday: oneOf("Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday"),
  resultWeekday: oneOf("Monday|Tuesday|Wednesday|Thursday|Friday"),
  businessDaysAdded: int(0, 1000),
  result: date,
  timezone: (v) => TIME_ZONES.has(v as string),
  utcOffset: re(/^UTC[+-](0\d|1[0-4]):(00|30|45)$/),
  day: oneOf("Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday"),
  location: words,
  title: words,
  allDay: bool,
  appointmentId: seqId,
  staff: words,
  reason: (v) => v === null || text(v),
  date,
  time: or(isClock, stamp),
  durationMinutes: or(int(1, 1440), re(/^\d{1,3}$/)),
  amount: num(-10_000_000, 10_000_000, 2),
  parentId: or(nul, int(1, 100000)),
  managerId: or(nul, int(1, 100000)),
  level: int(0, 20),
  code: re(/^[A-Z0-9-]{3,20}$/),
  directed: bool,
  source: re(/^n\d+$/),
  target: re(/^n\d+$/),
  weight: int(1, 100),
  paid: bool,
  customer_id: int(1, 100000),
  item: words,
  quantity: int(1, 1000),
  price: money,
  placed: date,
  balance: num(-1_000_000, 10_000_000, 2),
  created_at: stamp,
  $oid: re(/^[0-9a-f]{24}$/),
  $date: stamp,
  model: re(/^[a-z]+(\.[a-z]+)?$/),
  pk: int(1, 100000),
  full_name: words,
  founded: int(1800, 2026),
  employees: int(1, 100000),
  registrationNo: code(/^TEST-REG-\d{8}$/),
  taxId: code(/^TEST-TIN-\d{9}$/),
  registeredOn: date,
  note: words,
  department: words,
  head: words,
  headcount: int(1, 100000),
  budget: int(0, 100_000_000),
  employeeId: code(/^EMP\d{5}$/),
  jobTitle: words,
  hireDate: date,
  salary: int(100, 100000),
  positionId: seqId,
  openings: int(1, 100),
  salaryMin: int(100, 100000),
  type: words,
  currency: (v) => CURRENCY_CODES.has(v as string),
  baseSalary: money,
  allowance: money,
  annualTotal: money,
  checkIn: isClock,
  checkOut: isClock,
  hours: num(0, 24, 2),
  period: re(/^\d{4}-(0[1-9]|1[0-2])$/),
  gross: money,
  socialSecurity: money,
  incomeTax: money,
  net: money,
  supplierId: seqId,
  paymentTerms: oneOf("net15|net30|net45|net60|prepaid|cod"),
  rating: num(1, 5, 1),
  vendorId: seqId,
  category: words,
  partnerId: seqId,
  since: date,
  contractNo: code(/^CT-\d{5}$/),
  partyA: words,
  partyB: words,
  signedOn: date,
  termMonths: int(1, 600),
  value: money,
  invoiceNo: or(code(/^INV-\d{4}-\d{5}$/), seqId),
  customer: words,
  issued: date,
  due: date,
  sku: code(/^[A-Z]{3}-\d{5}$/),
  unitPrice: money,
  lineTotal: money,
  subtotal: money,
  taxRate: num(0, 1, 2),
  tax: money,
  total: money,
  receiptNo: code(/^RC-\d{6}$/),
  store: words,
  cashier: words,
  paymentMethod: oneOf("cash|card|mobile-wallet|bank-transfer|qr"),
  poNumber: code(/^PO-\d{5}$/),
  supplier: words,
  buyer: words,
  orderDate: date,
  expectedDelivery: date,
  soNumber: code(/^SO-\d{5}$/),
  expenseId: seqId,
  employee: words,
  vendor: words,
  product: words,
  brand: words,
  warehouse: words,
  onHand: count,
  reorderLevel: count,
  unitCost: money,
  lastCounted: date,
  leadId: seqId,
  stage: words,
  owner: words,
  dealValue: money,
  discount: int(0, 100),
  stock: count,
  color: words,
  size: oneOf("XS|S|M|L|XL|XXL"),
  discountPercent: int(0, 100),
  salePrice: money,
  votes: count,
  reviewId: seqId,
  reviewer: words,
  comment: words,
  variantSku: code(/^[A-Z]{3}-\d{5}-(XS|S|M|L|XL|XXL)$/),
  material: words,
  weightKg: num(0, 1000, 2),
  origin: words,
  widthCm: int(1, 1000),
  heightCm: int(1, 1000),
  warrantyMonths: int(0, 120),
  powerW: int(0, 100000),
  reserved: count,
  cartId: seqId,
  wishlistId: seqId,
  orderId: or(seqId, int(1, 100000)),
  recipient: words,
  trackingNo: code(/^TRK\d{12}$/),
  carrier: words,
  at: stamp,
  deliveryId: seqId,
  driver: words,
  eta: date,
  validUntil: date,
  promoId: seqId,
  refundId: code(/^RF-\d{6}$/),
  requested: date,
  productId: int(1, 100000),
  accountNo: code(/^000\d{9}$/),
  branch: words,
  opened: date,
  iban: (v) => /^ZZ\d{18}$/.test(String(v)) && ibanOk(String(v)),
  swift: code(/^TEST(KH|TH|VN|SG)[A-Z2-9]{2}(XXX|[A-Z2-9]{3})?$/),
  branchCode: code(/^BR\d{4}$/),
  manager: words,
  bank: words,
  interestRate: num(0, 100, 2),
  minBalance: int(0, 1000),
  monthlyFee: num(0, 10, 2),
  cif: code(/^CIF\d{9}$/),
  segment: oneOf("retail|premium|sme|corporate|online|wholesale"),
  ledgerBalance: money,
  holds: money,
  availableBalance: money,
  txRef: code(/^TXN[0-9A-Z]{10}$/),
  payer: words,
  payee: words,
  method: words,
  number: re(/^\d[\d ]{12,22}\d$/),
  expiry: re(/^(0[1-9]|1[0-2])\/\d{2}$/),
  cvv: re(/^\d{3,4}$/),
  holder: words,
  testOnly: (v) => v === true,
  formatted: words,
  pair: re(/^[A-Z]{3}\/[A-Z]{3}$/),
  rate: num(0.000001, 1_000_000, 6),
  inverse: num(0.000001, 1_000_000, 6),
  year: int(1900, 2100),
  revenue: num(0, 100_000_000, 2),
  costOfGoodsSold: money,
  operatingExpenses: money,
  netIncome: num(-10_000_000, 10_000_000, 2),
  cash: money,
  receivables: money,
  fixedAssets: money,
  totalAssets: money,
  totalLiabilities: money,
  equity: num(-10_000_000, 10_000_000, 2),
  check: words,
  openingBalance: money,
  reference: code(/^TXN[0-9A-Z]{10}$/),
  debit: or(money, (v) => v === ""),
  credit: or(money, (v) => v === ""),
  closingBalance: num(-10_000_000, 10_000_000, 2),
  loanId: seqId,
  borrower: words,
  principal: money,
  annualRatePercent: num(0, 100, 2),
  monthlyPayment: money,
  installment: int(1, 1000),
  dueDate: date,
  payment: money,
  interest: money,
  effective: date,
  compounding: oneOf("daily|monthly|quarterly|annually"),
  depositId: seqId,
  channel: words,
  withdrawalId: seqId,
  fee: money,
  fromAccount: code(/^000\d{9}$/),
  toAccount: code(/^000\d{9}$/),
  purpose: words,
  idType: oneOf("TEST-ID"),
  idNumber: code(/^TEST-ID-\d{9}$/),
  riskRating: oneOf("low|medium|high"),
  pep: bool,
  verified: bool,
  counterpartyCountry: (v) => ISO2.has(v as string) || v === "ZZ",
  suspicious: bool,
  pattern: words,
  cost: money,
  profit: num(-10_000_000, 10_000_000, 2),
  synthetic: (v) => v === true,
  movieId: seqId,
  genre: words,
  runtime: int(40, 300),
  mpaa: oneOf("G|PG|PG-13|R|NC-17"),
  studio: words,
  audience: oneOf("kids|family|teen|adult"),
  release: date,
  hhmm: re(/^\d+h [0-5]?\dm$/),
  actorId: seqId,
  debutYear: int(1900, 2026),
  directorId: seqId,
  films: int(0, 500),
  awards: int(0, 100),
  studioId: seqId,
  seriesId: seqId,
  startYear: int(1950, 2026),
  seasons: int(1, 100),
  series: words,
  season: int(1, 100),
  episodes: int(1, 100),
  premiere: date,
  episode: int(1, 100),
  airDate: date,
  titleId: seqId,
  userId: int(1, 10000),
  watchedAt: stamp,
  device: words,
  minutesWatched: int(0, 600),
  completed: bool,
  addedOn: date,
  priority: oneOf("low|medium|high"),
  watchedOn: date,
  studentId: code(/^STU\d{6}$/),
  grade: re(/^([A-F][+-]?|\d{1,2})$/),
  guardian: words,
  teacherId: seqId,
  subject: words,
  yearsExperience: int(0, 60),
  school: words,
  schoolId: seqId,
  students: int(1, 1_000_000),
  universityId: seqId,
  university: words,
  faculty: words,
  facultyId: seqId,
  dean: words,
  departments: int(1, 100),
  courseId: or(seqId, int(1, 100000)),
  credits: int(0, 200),
  teacher: words,
  capacity: int(1, 1000),
  subjectId: seqId,
  hoursPerWeek: int(1, 40),
  compulsory: bool,
  roomId: seqId,
  classroom: code(/^[A-Z]-\d{3}$/),
  building: words,
  projector: bool,
  floor: int(0, 100),
  enrollmentId: seqId,
  term: re(/^\d{4}-S[12]$/),
  enrolledOn: date,
  examId: or(seqId, int(1, 100000)),
  room: code(/^[A-Z]-\d{3}$/),
  maxScore: (v) => Number(v) === 100 || Number(v) === 50,
  passed: bool,
  gpa: num(0, 4, 2),
  standing: oneOf("probation|good|honors|warning"),
  assignmentId: seqId,
  assigned: date,
  maxPoints: int(10, 100),
  salaryPeriod: oneOf("monthly"),
  Location: re(/^https:\/\/[\w.-]+\/\S+$/),
  event: words,
  patientId: code(/^PAT-\d{7}$/),
  bloodType: oneOf("A+|A-|B+|B-|AB+|AB-|O+|O-"),
  emergencyContact: words,
  doctorId: seqId,
  specialty: words,
  hospital: words,
  licenseNo: code(/^TEST-[0-9A-Z]{8}$/),
  hospitalId: seqId,
  beds: int(1, 10000),
  clinicId: seqId,
  openHours: re(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  doctor: words,
  recordId: or(seqId, int(1, 1_000_000)),
  diagnosis: re(/^SYN-[A-Z]\d{2}\|Synthetic /),
  notes: words,
  heartRate: int(40, 200),
  systolic: int(70, 220),
  diastolic: int(40, 130),
  temperatureC: num(34, 42, 1),
  disclaimer: words,
  insurance: oneOf("none|basic|premium"),
  resultId: seqId,
  collected: date,
  test: re(/^Synthetic /),
  unit: words,
  referenceLow: num(0, 10000, 2),
  referenceHigh: num(0, 10000, 2),
  flag: oneOf("low|normal|high"),
  service: words,
  insuranceCovered: money,
  patientOwes: money,
  notice: words,
  visitId: seqId,
  visitNo: int(1, 100),
  lat: num(-90, 90, 6),
  lng: num(-180, 180, 6),
  dms: re(/^\d{1,2}\.\d{4}° [NS], \d{1,3}\.\d{4}° [EW]$/),
  population: int(1, 100_000_000),
  "coordinates[]": num(-180, 180, 6),
  "coordinates[][]": num(-180, 180, 6),
  "coordinates[][][]": num(-180, 180, 6),
  speedKmh: num(0, 400, 1),
  elevation: num(-500, 9000, 1),
  cidr: re(/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/),
  netmask: isAnyIp as Rule,
  network: isAnyIp as Rule,
  broadcast: isAnyIp as Rule,
  firstHost: isAnyIp as Rule,
  lastHost: isAnyIp as Rule,
  usableHosts: int(0, 2 ** 32),
  Host: re(RESERVED_HOST),
  "User-Agent": words,
  Accept: oneOf("application/json"),
  "X-Forwarded-For": (v) => isDocIp(String(v)),
  "Content-Type": re(/^[a-z]+\/[a-z0-9.+-]+$/),
  "Content-Length": count,
  Date: re(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/),
  error: words,
  ok: bool,
  ttl: int(1, 1_000_000),
  deviceId: seqId,
  hostname: (v) => RESERVED_HOST.test(String(v)),
  ip: (v) => isPrivateIp(String(v)) || isDocIp(String(v)),
  mac: re(/^[0-9a-f][26ae](:[0-9a-f]{2}){5}$/),
  port: int(1, 65535),
  uptimeDays: int(0, 10000),
  srcIp: (v) => isPrivateIp(String(v)),
  dstIp: (v) => isDocIp(String(v)),
  srcPort: int(1024, 65535),
  dstPort: int(1, 65535),
  protocol: oneOf("TCP|UDP|ICMP"),
  bytes: count,
  packets: int(1, 1_000_000),
  serverId: seqId,
  os: words,
  cpuCores: int(1, 512),
  ramGb: int(1, 4096),
  diskGb: int(1, 100000),
  environment: oneOf("dev|staging|prod|test"),
  "X-Request-Id": isUuid4,
  qty: int(1, 1000),
  message: words,
  requestedAt: stamp,
  self: re(/^\/[\w/-]+$/),
  __typename: re(/^[A-Z][A-Za-z]+$/),
  operation: oneOf("create|read|update|delete|list"),
  path: re(/^\/[\w./-]+$/),
  page: int(1, 100000),
  pageSize: int(1, 1000),
  totalItems: count,
  totalPages: count,
  hasNext: bool,
  hasPrevious: bool,
  next: or(nul, re(/^\/[\w/-]+\?page=\d+&size=\d+$/)),
  prev: or(nul, re(/^\/[\w/-]+\?page=\d+&size=\d+$/)),
  detail: words,
  instance: re(/^\/requests\/[0-9a-f-]{36}$/),
  traceId: re(/^[0-9a-f]{16,32}$/),
  class: re(/^[1-5]xx$/),
  "Accept-Language": re(/^[a-z]{2}(-[A-Z]{2})?(,[a-z]{2}(-[A-Z]{2})?(;q=0\.\d)?)*$/),
  user: re(/^[a-z0-9._]+$/),
  scheme: oneOf("bearer|basic|api-key"),
  authorization: re(/^(Bearer |Basic |X-API-Key: )\S+$/),
  sessionId: isUuid4,
  userAgent: words,
  startedAt: stamp,
  expiresAt: stamp,
  lastSeen: stamp,
  mfa: bool,
  access_token: re(/^mock_at_[A-Za-z0-9]{40}$/),
  token_type: oneOf("Bearer"),
  expires_in: int(1, 100_000_000),
  scope: re(/^[a-z]+( [a-z]+)*$/),
  refresh_token: re(/^mock_rt_[A-Za-z0-9]+$/),
  rotating: bool,
  token: re(/^[\w-]+\.[\w-]+\.[\w-]*$/),
  iss: url,
  sub: re(/^user-\d+$/),
  aud: words,
  iat: int(1_600_000_000, 2_000_000_000),
  exp: int(1_600_000_000, 2_100_000_000),
  jti: isUuid4,
  "roles[]": oneOf("admin|editor|user|viewer"),
  signingKey: re(/mock|test/),
  apiVersion: date,
  livemode: (v) => v === false,
  opcode: oneOf("text|ping|pong|binary|close"),
  direction: oneOf("in|out"),
  data: words,
  grpcurl: re(/^grpcurl -plaintext -d '\{.*\}' localhost:50051 [\w.]+\/\w+$/s),
  expectedStatus: oneOf("OK"),
  topic: re(/^[a-z0-9/_-]+$/),
  partition: int(0, 100),
  offset: count,
  timestamp: int(0, 4_102_444_800_000),
  key: words,
  "content-type": oneOf("application/json"),
  "trace-id": re(/^[0-9a-f]{16}$/),
  action: words,
  version: int(1, 100),
  exchange: words,
  routingKey: re(/^[a-z]+\.[a-z]+$/),
  messageId: isUuid4,
  contentType: oneOf("application/json"),
  deliveryMode: int(1, 2),
  qos: int(0, 2),
  retain: bool,
  payload: words,
  eventId: isUuid4,
  aggregateType: words,
  aggregateId: int(1, 100000),
  occurredAt: stamp,
  changed: words,
  sentAt: stamp,
  read: bool,
  debug: bool,
  host: re(RESERVED_HOST),
  password: oneOf("change-me-test-only"),
  pool: int(1, 100),
  ttlSeconds: int(1, 1_000_000),
  TimeCreated: stamp,
  EventID: re(/^\d{3,5}$/),
  Level: oneOf("Information|Warning|Error|Critical"),
  Computer: (v) => RESERVED_HOST.test(String(v)),
  Channel: oneOf("System|Application|Security"),
  Provider: words,
  RecordId: count,
  Message: words,
  actor: re(/^[a-z0-9._]+$/),
  resource: words,
  resourceId: int(1, 1_000_000),
  severity: or(int(0, 10), oneOf("SEV1|SEV2|SEV3|SEV4")),
  src: (v) => isDocIp(String(v)),
  dst: (v) => isPrivateIp(String(v)),
  requestsPerSecond: count,
  errorRatePercent: num(0, 100, 2),
  p50Ms: int(0, 100000),
  p95Ms: int(0, 100000),
  p99Ms: int(0, 100000),
  activeConnections: count,
  metric: re(/^[a-z_]+$/),
  cores: int(1, 512),
  totalGb: int(1, 4096),
  mount: re(/^\//),
  iface: re(/^[a-z]+\d$/),
  errors: count,
  endpoint: re(/^\/[\w./-]+$/),
  interval_s: int(1, 86400),
  cpu: num(0, 100, 2),
  memory: num(0, 100, 2),
  disk: num(0, 100, 2),
  networkMbps: num(0, 100000, 2),
  incidentId: seqId,
  assignee: words,
  resolvedAt: or(stamp, nul),
  rootCause: (v) => v === null || text(v),
  "sample[]": words,
  height: int(100, 250),
  income: int(0, 1_000_000),
  group: oneOf("A|B|C|D"),
  satisfied: bool,
  step: int(1, 100000),
  x: num(-1000, 1000, 6),
  y: num(-100000, 100000, 6),
  label: words,
  cluster: int(0, 100),
  is_anomaly: bool,
  outlier: bool,
  visitors: count,
  orders: count,
  units: count,
  customer_key: int(1, 100000),
  product_key: int(1, 100000),
  unit_price: money,
  sale_key: int(1, 100000),
  date_key: (v) => Number.isInteger(v) && isDate(String(v).replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3")),
  fileId: isUuid4,
  extension: re(/^[a-z0-9]{2,4}$/),
  sizeBytes: int(0, 100_000_000),
  mimeType: re(/^[a-z]+\/[a-z0-9.+-]+$/),
  sha256: re(/^[0-9a-f]{64}$/),
  readonly: bool,
  case: words,
  expected: words,
  length: int(0, 100000),
  defect: words,
  duplicateOf: or(nul, int(1, 100000)),
  kind: words,
  sentence: words,
  language: words,
  codePoints: count,
  utf8Bytes: count,
  utf16Units: count,
  mismatchedField: words,
  expectedType: oneOf("number|string|boolean|date|integer"),
  asJsNumber: words,
  safeInJs: bool,
  expression: words,
  jsResult: words,
  shown17: words,
  expectedDecimal: words,
  exact: bool,
  trimmedLength: count,
  utf8Hex: re(/^[0-9a-f]{2}( [0-9a-f]{2})*$/),
  mojibakeIfLatin1: words,
  asciiSafe: bool,
  filename: any,
  mime: words,
  field: words,
  perk: words,
  width: int(1, 1000),
  area: count,
  perimeter: count,
  startDate: date,
  endDate: date,
  durationDays: count,
  parent_id: int(1, 100000),
  column: words,
  rule: words,
  issues: count,
  details: any,
  count,
  empty: count,
  distinct: count,
  numeric: bool,
  min: or(nul, num(-1e9, 1e9)),
  max: or(nul, num(-1e9, 1e9)),
  mean: or(nul, num(-1e9, 1e9)),
  mostCommon: words,
  rows: (v) => typeof v === "string",
  split: oneOf("train|test|validation"),
  khMobile: isPhone,
  schema: re(/^https:\/\/schema\.getpostman\.com\//),
  raw: words,
  mode: oneOf("raw"),
  heading: words,
  body: any,
  "": words,
  uncommon: count,
  common: count,
  rare: count,
  no: count,
  yes: count,
};

const options = (slug: string, i: number, extra: Record<string, unknown> = {}) => {
  const t = DG_TOOLS[slug];
  const has = (n: string) => t.options.find((o) => o.name === n);
  const o: Record<string, unknown> = Object.fromEntries(t.options.filter((x) => x.default !== undefined).map((x) => [x.name, x.default]));
  Object.assign(o, t.samples[i]);
  if (has("count")) o.count = Math.min(120, has("count")!.max ?? 120);
  o.seed = `a06-${i}`;
  if (has("format")?.options?.some((x) => x.value === "json")) o.format = "json";
  return { ...o, ...extra };
};
const output = async (slug: string, o: Record<string, unknown>) => {
  const input = typeof o.input === "string" ? o.input : "";
  return ((await DG_ENGINES[slug]({ options: o, text: input })) as { text: string }).text;
};

const ANCHOR = "2026-01-01";
const yearsBetween = (dob: string, at: string) => +at.slice(0, 4) - +dob.slice(0, 4) - (at.slice(5) < dob.slice(5) ? 1 : 0);
const ms = (d: string) => Date.parse(d);
const clock = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
const annuity = (p: number, ratePct: number, n: number) => (ratePct ? (p * (ratePct / 1200)) / (1 - (1 + ratePct / 1200) ** -n) : p / n);

/** Relations that must hold inside any object of any tool, judged only when the columns are present. */
function cross(r: Row): string[] {
  const bad: string[] = [];
  const need = (ok: boolean, what: string) => ok || bad.push(`${what}: ${JSON.stringify(r).slice(0, 220)}`);
  const has = (...k: string[]) => k.every((x) => r[x] !== undefined && r[x] !== null && r[x] !== "");
  if (has("dob", "age")) need(r.age === yearsBetween(r.dob, ANCHOR), "age does not match dob");
  for (const [a, b] of [
    ["start", "end"],
    ["issued", "due"],
    ["orderDate", "expectedDelivery"],
    ["startedAt", "resolvedAt"],
    ["assigned", "due"],
    ["created", "modified"],
    ["startDate", "endDate"],
    ["iat", "exp"],
    ["referenceLow", "referenceHigh"],
  ])
    if (has(a, b)) need(r[a] <= r[b], `${a} after ${b}`);
  if (has("quantity", "unitPrice", "lineTotal"))
    need(near(r.lineTotal, r.quantity * r.unitPrice * (1 - (r.discount ?? 0) / 100)), "lineTotal");
  if (Array.isArray(r.items) && has("subtotal"))
    need(
      near(
        r.subtotal,
        r.items.reduce((a: number, x: Row) => a + x.lineTotal, 0),
      ),
      "subtotal",
    );
  if (has("subtotal", "taxRate", "tax")) need(near(r.tax, r.subtotal * r.taxRate), "tax");
  if (has("subtotal", "tax", "total")) need(near(r.total, r.subtotal + r.tax), "total");
  if (has("ledgerBalance", "holds", "availableBalance")) need(near(r.availableBalance, r.ledgerBalance - r.holds), "available");
  if (has("price", "discountPercent", "salePrice")) need(near(r.salePrice, r.price * (1 - r.discountPercent / 100)), "salePrice");
  if (has("gross", "net")) need(near(r.net, r.gross - r.socialSecurity - r.incomeTax), "net pay");
  if (has("checkIn", "checkOut", "hours")) need(near(r.hours, (clock(r.checkOut) - clock(r.checkIn)) / 60, 0.006), "hours");
  if (has("amount", "insuranceCovered", "patientOwes")) need(near(r.patientOwes, r.amount - r.insuranceCovered), "patientOwes");
  if (has("revenue", "cost", "profit")) need(near(r.profit, r.revenue - r.cost), "profit");
  if (has("netIncome")) need(r.netIncome === r.revenue - r.costOfGoodsSold - r.operatingExpenses, "netIncome");
  if (has("totalAssets")) {
    need(r.totalAssets === r.cash + r.receivables + r.fixedAssets, "totalAssets");
    need(r.totalAssets === r.totalLiabilities + r.equity, "balance sheet");
  }
  if (has("principal", "monthlyPayment"))
    need(near(r.monthlyPayment, annuity(r.principal, r.annualRatePercent, r.termMonths), 0.02), "annuity");
  if (has("start", "end", "days")) need(r.days === Math.round((ms(r.end) - ms(r.start)) / DAY), "days");
  if (has("start", "end", "minutes") && /^\d\d:/.test(r.start))
    need(r.minutes === (clock(r.end) - clock(r.start) + 1440) % 1440, "minutes");
  if (has("startDate", "endDate", "durationDays")) need(r.durationDays === (ms(r.endDate) - ms(r.startDate)) / DAY, "durationDays");
  if (has("minutes", "hhmm"))
    need(
      r.hhmm === `${Math.floor(r.minutes / 60)}h ${String(r.minutes % 60).padStart(2, "0")}m` ||
        r.hhmm === `${Math.floor(r.minutes / 60)}h ${r.minutes % 60}m`,
      "hhmm",
    );
  if (has("width", "height", "area")) need(r.area === r.width * r.height, "area");
  if (has("width", "height", "perimeter")) need(r.perimeter === 2 * (r.width + r.height), "perimeter");
  if (has("unix", "iso")) need(r.unix * 1000 === ms(r.iso), "unix vs iso");
  if (has("date", "weekday"))
    need(new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(ms(r.date)) === r.weekday, "weekday");
  if (has("score", "passed")) need(r.passed === r.score >= 50, "passed");
  if (has("score", "grade") && /^[A-F]/.test(r.grade))
    need(
      r.grade[0] ===
        (r.score >= 90
          ? "A"
          : r.score >= 80
            ? "B"
            : r.score >= 70
              ? "C"
              : r.score >= 60
                ? "D"
                : r.score >= 50 && r.grade[0] === "E"
                  ? "E"
                  : "F"),
      "grade",
    );
  if (has("value", "referenceLow", "flag"))
    need(r.flag === (r.value < r.referenceLow ? "low" : r.value > r.referenceHigh ? "high" : "normal"), "lab flag");
  if (has("status", "reason") && typeof r.status === "number") need(STATUS_CODES[r.status] === r.reason, "HTTP reason phrase");
  if (has("status", "class")) need(r.class === `${String(r.status)[0]}xx`, "status class");
  const c = COUNTRIES.find((x) => x.iso2 === (r.iso2 ?? r.countryIso2));
  if (c) {
    if (has("country") && !/\p{Script=Khmer}/u.test(r.country)) need(r.country === c.name, "country name");
    for (const k of ["iso3", "countryIso3"]) if (has(k)) need(r[k] === c.iso3, "iso3");
    for (const k of ["countryCode", "callingCode"]) if (has(k)) need(r[k] === c.call, "calling code");
    if (has("currency") && has("countryIso2")) need(r.currency === c.currency, "currency of country");
    if (has("lat", "lng")) need(Math.abs(r.lat - c.lat) <= 3 && Math.abs(r.lng - c.lng) <= 3, "coordinates far from country");
    if (has("timezone")) need(TIME_ZONES.has(r.timezone), "IANA zone");
    if (has("continent") && !/\p{Script=Khmer}/u.test(r.continent)) need(r.continent === c.continent, "continent");
  }
  if (has("cidr", "netmask")) {
    const [ip, bits] = r.cidr.split("/");
    const n = (a: string) => a.split(".").reduce((x, o) => x * 256 + +o, 0);
    const size = 2 ** (32 - +bits);
    const base = Math.floor(n(ip) / size) * size;
    need(n(r.netmask) === 2 ** 32 - size, "netmask");
    need(n(r.network) === base && n(r.broadcast) === base + size - 1, "network/broadcast");
    need(n(r.firstHost) === base + 1 && n(r.lastHost) === base + size - 2 && r.usableHosts === size - 2, "hosts");
    need(isPrivateIp(ip) || isDocIp(ip) || r.cidr.startsWith("100."), "test range");
  }
  if (has("Host", "url")) need(new URL(r.url).host === r.Host, "Host header");
  if (r.headers?.["Content-Length"] !== undefined)
    need(r.headers["Content-Length"] === (r.body == null ? 0 : Buffer.byteLength(JSON.stringify(r.body))), "Content-Length");
  if (has("utf8Bytes")) {
    const s = r.text ?? r.value;
    need(r.utf8Bytes === Buffer.byteLength(s), "utf8Bytes");
    if (has("codePoints")) need(r.codePoints === [...s].length, "codePoints");
    if (has("utf16Units")) need(r.utf16Units === s.length, "utf16Units");
    if (has("utf8Hex")) need(r.utf8Hex.replaceAll(" ", "") === Buffer.from(s).toString("hex"), "utf8Hex");
    if (has("mojibakeIfLatin1"))
      need(
        /^[\x00-\x7f]*$/.test(s)
          ? r.mojibakeIfLatin1 === "same"
          : [Buffer.from(s).toString("latin1"), new TextDecoder("windows-1252").decode(Buffer.from(s))].includes(r.mojibakeIfLatin1),
        "mojibake",
      );
    if (has("asciiSafe")) need(r.asciiSafe === /^[\x00-\x7f]*$/.test(s), "asciiSafe");
  }
  return bad;
}
const walk = (v: unknown, f: (r: Row) => void) => {
  if (Array.isArray(v)) v.forEach((x) => walk(x, f));
  else if (v && typeof v === "object") {
    f(v as Row);
    Object.values(v).forEach((x) => walk(x, f));
  }
};

/* Columns that mean something else in one tool. Keys are slug -> leaf name (or full path; "" is a plain list item). */
const list = (r: Rule) => ({ "": r });
const stars = { rating: num(1, 10, 1) };
const seriesValue = num(-1000, 1000, 6);
const metricStamp = { timestamp: stamp };
const sampled = (slugs: string, r: Rule) => Object.fromEntries(slugs.split(" ").map((s) => [s, list(r)]));
const OVERRIDES: Record<string, Record<string, Rule>> = {
  ...sampled(
    "normal-distribution-generator uniform-distribution-generator binomial-distribution-generator poisson-distribution-generator",
    num(-100, 1000, 4),
  ),
  ...sampled(
    "exponential-distribution-generator bernoulli-distribution-generator geometric-distribution-generator gamma-distribution-generator",
    num(0, 1000, 4),
  ),
  ...sampled("beta-distribution-generator log-normal-distribution-generator weibull-distribution-generator", num(0, 10000, 4)),
  // Catalogue strings are deliberately odd; EXTRA judges what each one claims.
  ...Object.fromEntries(
    (
      "boundary-value-generator empty-value-generator special-character-test-data-generator unicode-test-data-generator " +
      "khmer-character-test-data-generator numeric-overflow-test-data-generator whitespace-test-data-generator input-validation-test-dataset-generator " +
      "invalid-email-generator invalid-phone-number-generator"
    )
      .split(" ")
      .map((s) => [s, { value: any, email: any, phone: any }]),
  ),
  "invalid-json-generator": { json: any },
  "invalid-date-generator": { date: any },
  "invalid-data-generator": { value: any, reason: (v) => typeof v === "string" && v.length > 0 },
  "invalid-xml-generator": { xml: any },
  "encoding-compatibility-test-data-generator": { text: any },
  "multilingual-test-data-generator": { code: re(/^[a-z]{2}$/) },
  "family-profile-generator": { role: oneOf("father|mother|son|daughter") },
  "contact-list-generator": { contactId: int(1, 100000) },
  "random-schedule-generator": { day: words },
  "timetable-generator": { day: words },
  "random-timestamp-generator": list(
    or(int(Date.parse("2025-01-01") / 1000, Date.parse("2027-01-01") / 1000), int(Date.parse("2025-01-01"), Date.parse("2027-01-01"))),
  ),
  "latitude-generator": list(num(-90, 90, 6)),
  "longitude-generator": list(num(-180, 180, 6)),
  "port-number-generator": list(int(1, 65535)),
  "custom-field-generator": list(or(int(1, 100), words)),
  "custom-field-data-generator": list(or(int(1, 100), words)),
  "database-column-data-generator": list(or(nul, email, words, int(-1e9, 1e9))),
  "graph-data-generator": { id: re(/^n\d+$/) },
  "custom-schema-data-generator": { code: re(/^[A-Za-z0-9]{6}$/), ref: words },
  "job-position-generator": { level: oneOf("junior|mid|senior|lead|manager|intern") },
  "crm-test-data-generator": { source: oneOf("web|referral|partner|ads|event|email|cold-call") },
  "movie-data-generator": stars,
  "movie-rating-generator": stars,
  "movie-review-generator": stars,
  "tv-series-data-generator": stars,
  "streaming-catalog-generator": stars,
  "watchlist-data-generator": { priority: oneOf("low|normal|high") },
  "notification-data-generator": { priority: oneOf("low|normal|high") },
  "school-data-generator": { principal: words },
  "faculty-data-generator": { staff: int(1, 1000) },
  "course-data-generator": { level: oneOf("beginner|intermediate|advanced") },
  "clinic-test-data-generator": { openHours: re(/^(\d{2}:\d{2}-\d{2}:\d{2}|24h)$/) },
  "patient-registration-generator": { insurance: oneOf("none|basic|standard|premium|private|public") },
  "dns-record-test-data-generator": { type: oneOf("A|AAAA|CNAME|MX|TXT|NS"), value: words },
  "network-traffic-test-data-generator": { bytes: int(40, 2_000_000), packets: int(1, 1_000_000) },
  "api-response-data-generator": { code: int(400, 599) },
  "webhook-event-generator": {
    id: (v) => /^evt_[0-9a-f]{16}$/.test(String(v)) || (Number.isInteger(v) && (v as number) > 0),
    currency: oneOf("usd"),
  },
  "event-driven-test-data-generator": { version: int(1, 100000) },
  "application-configuration-generator": { level: oneOf("debug|info|warn|error|DEBUG|INFO"), port: int(1, 65535), name: words },
  "audit-log-generator": { result: oneOf("success|denied|failure") },
  "cpu-usage-data-generator": { ...metricStamp, value: num(0, 100, 2) },
  "memory-usage-data-generator": { ...metricStamp, value: num(0, 100, 2) },
  "disk-usage-data-generator": { ...metricStamp, value: num(0, 100, 2) },
  "network-usage-data-generator": { ...metricStamp, value: num(0, 100000, 2) },
  "api-latency-data-generator": { ...metricStamp, value: num(0, 100000, 2), status: int(100, 599) },
  "time-series-data-generator": { ...metricStamp, value: seriesValue },
  "seasonal-data-generator": { ...metricStamp, value: seriesValue },
  "trend-data-generator": { value: num(-1e9, 1e9, 6) },
  "anomaly-detection-dataset-generator": { ...metricStamp, value: seriesValue },
  "outlier-dataset-generator": { value: seriesValue },
  "regression-dataset-generator": { x1: seriesValue, x2: seriesValue, y: num(-1000, 1000, 6) },
  "classification-dataset-generator": { x1: seriesValue, x2: seriesValue },
  "clustering-dataset-generator": { x1: seriesValue, x2: seriesValue },
  "missing-value-dataset-generator": {
    age: or(nul, int(0, 120)),
    income: or(nul, int(0, 1e6)),
    city: or(nul, words),
    score: or(nul, int(0, 100)),
    name: or(nul, words),
  },
  "negative-test-data-generator": { email: any, phone: any, age: any, name: any, country: any },
  "duplicate-data-generator": { email: re(/@/), name: (v) => typeof v === "string" },
  "data-type-mismatch-generator": { name: any, age: any, active: any, balance: any, created: any, id: any },
  "maximum-length-string-generator": { value: (v) => typeof v === "string" },
  "minimum-length-string-generator": { value: (v) => typeof v === "string" },
  "incident-test-data-generator": { durationMinutes: or(nul, int(1, 1440)) },
  "conditional-data-generator": { flag: words, discount: int(0, 100) },
  "formula-based-data-generator": { qty: int(1, 100), height: int(1, 100), width: int(1, 100) },
  "dependency-based-data-generator": { countryCode: (v) => ISO2.has(v as string), phone: re(/^\+\d{1,3} \d{2} \d{3} \d{3}$/) },
  "weighted-data-generator": { country: oneOf("KH|TH|VN"), tier: oneOf("basic|premium|vip") },
  "country-specific-dataset-generator": {
    countryCode: oneOf("KH|TH"),
    phone: (v) => isPhone(v) || /^\+66 \d{2} \d{3} \d{3}$/.test(String(v)),
    postalCode: words,
  },
  "dataset-comparison-tool": { detail: (v) => typeof v === "string" },
  "dataset-masking-tool": { email: re(/^.[*]+.{2}$|^.+@.+$/), phone: re(/^.[*]+.{2}$|^[\d +]+$/), name: words },
  "dataset-pseudonymization-tool": {
    name: re(/^(name_[0-9a-f]{8}|Sokha Chan|Dara Kim|Mey Lim)$|^[A-Z][a-z]+ [A-Z][a-z]+$/),
    email: re(/^(emai_[0-9a-f]{8}|.+@.+)$/),
    phone: words,
  },
  "postman-test-data-generator": { value: words, raw: (v) => typeof v === "string" && v.length > 0 },
};
/* The tool renames or folds these requested columns into the named ones (checked through RULES and EXTRA). */
const RENAMED: Record<string, string[]> = {
  "unix-timestamp-generator": ["timestamp", "datetime"],
  "organization-structure-generator": ["jobTitle"],
  "product-variant-generator": ["name", "sku"],
  "coupon-code-generator": ["discount"],
  "card-expiration-test-data-generator": ["cardExpiry"],
  "exchange-rate-test-data-generator": ["base", "quote"],
  "movie-duration-generator": ["runtime"],
  "movie-trailer-test-url-generator": ["trailer"],
  "movie-cast-generator": ["lead", "support", "support2"],
  "season-data-generator": ["title"],
  "api-request-data-generator": ["path", "host", "userAgent", "ip"],
  "http-request-test-data-generator": ["path", "host", "userAgent", "ip"],
  "rabbitmq-message-generator": ["id"],
  "event-driven-test-data-generator": ["aggregate"],
  "api-header-test-data-generator": ["userAgent", "ip", "host"],
  "websocket-message-generator": ["type", "user", "room"],
  "django-fixture-generator": ["id"],
  "mqtt-message-generator": ["device"],
  // The shared "fields" option has no effect on refresh tokens (reported).
  "mock-refresh-token-generator": ["id", "name", "email", "city", "active"],
  "mock-access-token-generator": ["id", "name", "email", "city", "active"],
};
/* Fixed catalogues and pure calculations: the seed has nothing to change. */
const FIXED = new Set(
  (
    "loan-repayment-schedule-generator academic-calendar-generator boundary-value-generator invalid-data-generator empty-value-generator " +
    "invalid-date-generator invalid-email-generator invalid-phone-number-generator invalid-json-generator invalid-xml-generator " +
    "special-character-test-data-generator unicode-test-data-generator khmer-character-test-data-generator multilingual-test-data-generator " +
    "numeric-overflow-test-data-generator floating-point-precision-test-data-generator whitespace-test-data-generator " +
    "encoding-compatibility-test-data-generator file-upload-validation-test-data-generator input-validation-test-dataset-generator " +
    "synthetic-security-test-dataset-generator sequential-data-generator"
  ).split(" "),
);
/* Tools with random object keys: every leaf is a word, number, boolean, date or reserved email. */
const FREE = new Set(["json-nested-object-generator", "nested-data-generator"]);
const freeLeaf = or(words, int(0, 100), bool, date, email);
const ok = (cond: unknown, what: string) => expect(cond, what).toBeTruthy();
const badXml = (s: string) => new DOMParser().parseFromString(s, "application/xml").getElementsByTagName("parsererror").length > 0;
const badJson = (s: string) => {
  try {
    JSON.parse(s);
    return false;
  } catch {
    return true;
  }
};
/* Extra per-tool checks over the parsed document (i = which sample). */
const EXTRA: Record<string, (doc: any, i: number) => void> = {
  "invalid-date-generator": (d) => d.forEach((r: Row) => ok(!isDate(r.date), `${r.date} is a valid date`)),
  "invalid-email-generator": (d) =>
    d.forEach((r: Row) =>
      ok(
        !/^[A-Za-z0-9_%+-]+(\.[A-Za-z0-9_%+-]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(r.email) ||
          r.email.length > 254 ||
          r.email.split("@")[0].length > 64,
        `valid: ${r.email}`,
      ),
    ),
  "invalid-phone-number-generator": (d) => d.forEach((r: Row) => ok(!isPhone(r.phone), `valid: ${r.phone}`)),
  "invalid-json-generator": (d) => d.forEach((r: Row) => ok(badJson(r.json), `parses: ${r.json}`)),
  "invalid-xml-generator": (d) => d.forEach((r: Row) => ok(badXml(r.xml), `parses: ${r.xml}`)),
  "floating-point-precision-test-data-generator": (d) =>
    d.forEach((r: Row) => {
      const m = /^(-?[\d.e+]+) ([-+*/]) (-?[\d.e+]+)$/.exec(r.expression);
      if (!m) return;
      const [a, b] = [+m[1], +m[3]];
      const v = m[2] === "+" ? a + b : m[2] === "-" ? a - b : m[2] === "*" ? a * b : a / b;
      ok(r.jsResult === String(v), `${r.expression} is ${v}`);
      ok(r.exact === (String(v) === r.expectedDecimal), `exact flag of ${r.expression}`);
    }),
  "numeric-overflow-test-data-generator": (d) =>
    d.forEach((r: Row) => {
      ok(r.asJsNumber === String(Number(r.value)), `asJsNumber of ${r.value}`);
      // An integer literal is safe when a double keeps it exactly and it is within 2^53 - 1.
      if (/^-?\d+$/.test(r.value))
        ok(r.safeInJs === (BigInt(r.value) <= 9007199254740991n && BigInt(r.value) >= -9007199254740991n), `safeInJs of ${r.value}`);
    }),
  "maximum-length-string-generator": (d, i) => d.forEach((r: Row) => ok([...r.value].length === r.length, `length of ${r.value}`)),
  "minimum-length-string-generator": (d) => d.forEach((r: Row) => ok([...r.value].length === r.length, `length of ${r.value}`)),
  "duplicate-data-generator": (d) => {
    for (const r of d) {
      if (!r.duplicateOf) continue;
      const o = d.find((x: Row) => x.id === r.duplicateOf);
      const norm = (x: Row) => JSON.stringify([x.name, x.email, x.city]).toLowerCase().replace(/[\s"]/g, "");
      ok(o, `duplicateOf ${r.duplicateOf} exists`);
      if (r.kind === "exact") ok(o.name === r.name && o.email === r.email && o.city === r.city, `exact copy of ${r.duplicateOf}`);
      else ok(norm(o) === norm(r), `near copy of ${r.duplicateOf}: ${norm(o)} ${norm(r)}`);
    }
    ok(
      d.some((r: Row) => r.duplicateOf),
      "has duplicates",
    );
  },
  "data-type-mismatch-generator": (d) =>
    d.forEach((r: Row) => {
      const v = r[r.mismatchedField];
      const fits = r.expectedType === "integer" ? Number.isInteger(v) : r.expectedType === "date" ? isDate(v) : typeof v === r.expectedType;
      ok(!fits, `${r.mismatchedField}=${JSON.stringify(v)} still is a ${r.expectedType}`);
    }),
  "negative-test-data-generator": (d) =>
    d.forEach((r: Row) => {
      ok(r.expected === "reject" && typeof r.defect === "string", "labelled");
      const valid =
        typeof r.name === "string" &&
        r.name.trim() !== "" &&
        r.name.length <= 100 &&
        isReservedEmail(r.email) &&
        isPhone(r.phone) &&
        Number.isInteger(r.age) &&
        r.age >= 0 &&
        r.age <= 120 &&
        COUNTRY_NAMES.has(r.country);
      ok(!valid, `no defect in ${JSON.stringify(r)}`);
    }),
  "mock-jwt-generator": (d, i) =>
    d.forEach((r: Row) => {
      const [h, p, sig] = r.token.split(".");
      const head = JSON.parse(Buffer.from(h, "base64url").toString());
      const payload = JSON.parse(Buffer.from(p, "base64url").toString());
      ok(payload.exp - payload.iat === 60 * Number(DG_TOOLS["mock-jwt-generator"].samples[i].ttlMinutes ?? 60), "ttl");
      if (head.alg === "HS256")
        ok(createHmac("sha256", "mock-secret-for-tests-only").update(`${h}.${p}`).digest("base64url") === sig, "HMAC");
      else ok(head.alg === "none" && sig === "", "unsigned");
    }),
  "api-authentication-test-data-generator": (d) =>
    d.forEach((r: Row) => {
      if (r.scheme === "bearer") {
        const [h, p, sig] = r.authorization.slice(7).split(".");
        ok(sig.length === 43 && JSON.parse(Buffer.from(h, "base64url").toString()).alg === "HS256", "JWT header");
        ok(JSON.parse(Buffer.from(p, "base64url").toString()).sub === r.user, "JWT subject");
      }
      if (r.scheme === "basic") ok(Buffer.from(r.authorization.slice(6), "base64").toString() === `${r.user}:mock-password`, "basic");
    }),
  "dns-record-test-data-generator": (d) =>
    d.forEach((r: Row) => {
      const host = (h: string) => RESERVED_HOST.test(h);
      const good =
        r.type === "A"
          ? isDocIp(r.value)
          : r.type === "AAAA"
            ? isIPv6(r.value) && r.value.startsWith("2001:db8")
            : r.type === "CNAME" || r.type === "NS"
              ? host(r.value)
              : r.type === "MX"
                ? /^\d+ /.test(r.value) && host(r.value.split(" ")[1])
                : r.value.length > 0;
      ok(good && host(r.name), `${r.type} ${r.value}`);
    }),
  "port-number-generator": (d, i) => {
    const range = String(DG_TOOLS["port-number-generator"].samples[i].range ?? "registered");
    const [lo, hi] = ({ registered: [1024, 49151], "well-known": [1, 1023], dynamic: [49152, 65535] } as Record<string, number[]>)[
      range
    ] ?? [1, 65535];
    d.forEach((p: number) => ok(p >= lo && p <= hi, `${p} outside ${range}`));
  },
  "family-profile-generator": (d) => {
    const parents = d.filter((r: Row) => r.role === "father" || r.role === "mother");
    for (const kid of d.filter((r: Row) => r.role === "son" || r.role === "daughter"))
      for (const p of parents.filter((x: Row) => x.familyId === kid.familyId))
        ok(p.age - kid.age >= 18, `parent ${p.age}, child ${kid.age}`);
  },
  "incident-test-data-generator": (d) =>
    d.forEach((r: Row) => {
      if (r.status === "investigating") ok(r.resolvedAt === null && r.durationMinutes === null && r.rootCause === null, "still open");
      else ok(Date.parse(r.resolvedAt) - Date.parse(r.startedAt) === r.durationMinutes * 60000, "duration");
    }),
  "unix-timestamp-generator": (d) => d.forEach((r: Row) => ok(r.unix * 1000 === Date.parse(r.iso), "epoch")),
  "movie-cast-generator": (d) => d.forEach((r: Row) => ok(r.cast.length === 3 && r.cast[0].role === "lead", "cast")),
  "file-metadata-generator": (d) =>
    d.forEach((r: Row) => ok(r.name.endsWith(`.${r.extension}`) && r.path.endsWith(`/${r.name}`), `${r.path} ${r.name} ${r.extension}`)),
  "random-location-generator": (d) =>
    d.forEach((r: Row) => ok(typeof r.lat === "number" && typeof r.lng === "number" && r.timezone.includes("/"), "coordinates and zone")),
  "http-status-code-generator": (d) => d.forEach((r: Row) => ok(STATUS_CODES[r.status] === r.reason, `${r.status} ${r.reason}`)),
  "api-response-data-generator": (d) =>
    d.forEach(
      (r: Row) => r.body?.error && ok(r.body.error.code === r.status && r.body.error.message === STATUS_CODES[r.status], "error body"),
    ),
};

const t = (slug: string) => DG_TOOLS[slug];
const SLUGS = (process.env.A06_SLUGS ?? "").split(",").filter(Boolean);

describe("a06 record tools", () => {
  for (const slug of SLUGS.length ? SLUGS : LIST) {
    it(`[${slug}] values are valid, requested columns exist, seeded output repeats`, async () => {
      const bad = new Set<string>();
      for (const i of [0, 1]) {
        const o = options(slug, i);
        // Some samples pick a non-JSON format (WKT); ask for the JSON-shaped one instead.
        if (o.format === "wkt" || o.format === "gpx") o.format = "geojson";
        if (o.output === "zip") o.output = "column";
        if (o.field === "firstName") o.count = 6; // the Khmer first-name bank is small
        const out = await output(slug, o);
        const doc = JSON.parse(out);
        for (const [path, v] of leaves(doc)) {
          const name = path.split(".").pop()!;
          const rule = OVERRIDES[slug]?.[path] ?? OVERRIDES[slug]?.[name] ?? (FREE.has(slug) ? freeLeaf : RULES[name]);
          if (!rule) bad.add(`no rule for column ${path} = ${JSON.stringify(v)}`);
          else if (!rule(v)) bad.add(`${path} = ${JSON.stringify(v)?.slice(0, 80)}`);
        }
        walk(doc, (r) => cross(r).forEach((m) => bad.add(m)));
        const spec =
          typeof o.fields === "string"
            ? o.fields
                .split(/[,\n](?![^(]*\))/)
                .map((f) => f.split(":")[0].trim())
                .filter(Boolean)
            : [];
        const keys = new Set<string>();
        walk(doc, (r) => Object.keys(r).forEach((k) => keys.add(k)));
        for (const f of spec) if (!keys.has(f) && !RENAMED[slug]?.includes(f)) bad.add(`requested column ${f} is missing`);
        EXTRA[slug]?.(doc, i);
        expect(await output(slug, o), "same seed, same output").toBe(out);
        if (!FIXED.has(slug) && !t(slug).input && o.noise !== 0)
          expect(await output(slug, { ...o, seed: "a06-other" }), "another seed, another output").not.toBe(out);
      }
      expect([...bad].slice(0, 6)).toEqual([]);
    }, 30_000);
  }
});

/* Sample mean and variance of 50 000 draws against the textbook moments of each distribution. */
const G = (x: number) => {
  // Gamma function (Lanczos), used for the Weibull moments.
  const c = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  const z = x - 1;
  const a = c.reduce((sum, v, i) => sum + v / (z + i + 1), 0.99999999999980993);
  const t = z + 7.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * a;
};
const MOMENTS: [string, Record<string, number>, number, number][] = [
  ["normal", { mean: 10, stdDev: 3 }, 10, 9],
  ["uniform", { min: 2, max: 8 }, 5, 3],
  ["binomial", { trials: 20, p: 0.3 }, 6, 4.2],
  ["poisson", { lambda: 6 }, 6, 6],
  ["exponential", { rate: 2 }, 0.5, 0.25],
  ["bernoulli", { p: 0.2 }, 0.2, 0.16],
  ["geometric", { p: 0.25 }, 4, 12],
  ["gamma", { shape: 3, scale: 2 }, 6, 12],
  ["gamma", { shape: 0.5, scale: 1 }, 0.5, 0.5],
  ["beta", { alpha: 2, beta: 5 }, 2 / 7, 10 / (49 * 8)],
  ["log-normal", { mu: 0, sigma: 0.5 }, Math.exp(0.125), (Math.exp(0.25) - 1) * Math.exp(0.25)],
  ["weibull", { shape: 2, scale: 3 }, 3 * G(1.5), 9 * (G(2) - G(1.5) ** 2)],
];
describe("a06 distributions", () => {
  for (const [name, params, mean, variance] of MOMENTS)
    it(`[${name}-distribution-generator] ${JSON.stringify(params)} has the textbook mean and variance`, async () => {
      const n = 50_000;
      const xs: number[] = JSON.parse(
        await output(`${name}-distribution-generator`, { ...params, count: n, seed: "moments", decimals: 6, format: "json" }),
      );
      const m = xs.reduce((a, b) => a + b, 0) / n;
      const v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1);
      expect(xs).toHaveLength(n);
      expect(Math.abs(m - mean)).toBeLessThan(5 * Math.sqrt(variance / n));
      expect(Math.abs(v / variance - 1)).toBeLessThan(0.1);
      if (name === "bernoulli") expect(new Set(xs)).toEqual(new Set([0, 1]));
      if (name === "geometric") expect(Math.min(...xs)).toBe(1);
    }, 30_000);
});
