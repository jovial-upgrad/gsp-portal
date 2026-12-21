/**
 * More recruitment partners (Jovial, 4 Dec: "dashboard data should come from real data"): seeded **records** that join
 * the hand-written sample partners, so every page and the dashboards share one set. Repeatable (a fixed seed). Where a
 * partner is, who looks after it and who checks its applications come from GSP · Admin's records: the sales regions
 * (their countries, Admissions and Recruitment queues) and the people in those queues. Nothing derived is stored.
 *
 * The names, cities and contact people below are sample record content (as the hand-written partners' are).
 */
import { peopleOf, recruitmentQueueOf, sampleQueues, sampleRegions, sampleUsers, type Queue, type Region, type User } from '../admin/data/config';
import { countryByName, FOUND_US } from './partners';
import type { RecruitmentPartner, RpDoc, RpStatus } from '../institution/data/records';

/** A seeded, repeatable random sequence. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- sample record content: people's names, agency names, cities ---------- */
export const FIRST: Record<string, string[]> = {
  India: ['Aarav', 'Diya', 'Rohan', 'Ananya', 'Kabir', 'Isha', 'Arjun', 'Meera', 'Vihaan', 'Saanvi', 'Aditi', 'Kavya', 'Rahul', 'Pooja', 'Siddharth', 'Neha', 'Harpreet', 'Gurpreet', 'Jaspreet', 'Simran', 'Akhil', 'Anjali', 'Nikhil', 'Lekshmi'],
  Bangladesh: ['Rafiq', 'Nusrat', 'Tanvir', 'Farhana', 'Shakib', 'Mim', 'Arif', 'Sadia', 'Imran', 'Tasnim'],
  Nepal: ['Suman', 'Anjali', 'Bikash', 'Sabina', 'Prakash', 'Rojina', 'Nabin', 'Sita'],
  'Sri Lanka': ['Kasun', 'Nethmi', 'Dilan', 'Sanduni', 'Ravindu', 'Ishara'],
  Vietnam: ['Minh', 'Linh', 'Huy', 'Trang', 'Duc', 'Ngoc', 'Anh', 'Thao'],
  Pakistan: ['Ali', 'Ayesha', 'Hamza', 'Fatima', 'Usman', 'Zainab'],
  Philippines: ['Paolo', 'Bea', 'Miguel', 'Andrea', 'Carlo', 'Jasmine'],
  other: ['Daniel', 'Grace', 'Samuel', 'Faith', 'Juan', 'Maria', 'Ahmed', 'Aisha', 'Kofi', 'Ama', 'Lucas', 'Sofia'],
};
export const LAST: Record<string, string[]> = {
  India: ['Sharma', 'Patel', 'Singh', 'Kaur', 'Nair', 'Reddy', 'Iyer', 'Gupta', 'Menon', 'Shah', 'Joshi', 'Verma', 'Pillai', 'Kumar'],
  Bangladesh: ['Ahmed', 'Rahman', 'Hossain', 'Islam', 'Akter', 'Chowdhury'],
  Nepal: ['Shrestha', 'Thapa', 'Gurung', 'Tamang', 'Rai', 'Karki'],
  'Sri Lanka': ['Perera', 'Fernando', 'Silva', 'Jayasinghe', 'Wickramasinghe'],
  Vietnam: ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Vu'],
  Pakistan: ['Khan', 'Malik', 'Qureshi', 'Siddiqui', 'Butt'],
  Philippines: ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Garcia'],
  other: ['Okafor', 'Mensah', 'Garcia', 'Lopez', 'Khan', 'Ali', 'Santos', 'Otieno'],
};
const AGENCY_WORDS = [
  ['Global', 'Bright', 'Pathway', 'Summit', 'Study', 'Unique', 'Prime', 'Elite', 'Future', 'Aspire', 'Vision', 'Royal', 'Smart', 'Golden', 'Blue Sky', 'Compass', 'Bridge', 'Beacon'],
  ['Overseas', 'Education', 'Abroad', 'Consultants', 'Edu Services', 'Study Centre', 'Careers', 'Academy'],
];
/** Cities partners sit in, by country, with their state or province (sample records). Elsewhere: a state from the country list. */
const PLACES: Record<string, [string, string][]> = {
  India: [['Punjab', 'Amritsar'], ['Punjab', 'Ludhiana'], ['Haryana', 'Karnal'], ['Delhi', 'New Delhi'], ['Gujarat', 'Ahmedabad'], ['Gujarat', 'Vadodara'], ['Maharashtra', 'Pune'], ['Telangana', 'Hyderabad'], ['Andhra Pradesh', 'Vijayawada'], ['Kerala', 'Kochi'], ['Tamil Nadu', 'Chennai'], ['Karnataka', 'Mangaluru']],
  Bangladesh: [['Dhaka Division', 'Dhaka'], ['Chittagong Division', 'Chittagong'], ['Sylhet Division', 'Sylhet'], ['Khulna Division', 'Khulna']],
  Nepal: [['Bagmati Zone', 'Kathmandu'], ['Gandaki Zone', 'Pokhara'], ['Lumbini Zone', 'Butwal']],
  'Sri Lanka': [['Western Province', 'Colombo'], ['Central Province', 'Kandy']],
  Vietnam: [['Hồ Chí Minh', 'Ho Chi Minh City'], ['Hà Nội', 'Hanoi'], ['Đà Nẵng', 'Da Nang']],
  Pakistan: [['Punjab', 'Lahore'], ['Sindh', 'Karachi'], ['Islamabad Capital Territory', 'Islamabad']],
  Philippines: [['Metro Manila', 'Manila'], ['Cebu', 'Cebu City']],
};
export const namesFor = (country: string) => (FIRST[country] ? country : 'other');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** How many seeded partners (beside the hand-written ones). */
export const BULK_RPS = 25;
const SEED = 4_12_2026;
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Admin's regions that have countries (where partners can be), in Admin's order. */
export const partnerRegions = (regions: Region[], queues: Queue[]) => regions.filter((r) => r.countries.length && recruitmentQueueOf(r.name, queues) && r.queue);

/** A seeded partner: the record, and where it sits (its sales region, state). */
/** `quietFrom`: a seeded fact, the day the agency stopped sending applications (the dormant rule reads its applications, not this). */
export type BulkRp = RecruitmentPartner & { region: string; state: string; quietFrom?: string };

let made: BulkRp[] | null = null;
/**
 * The seeded partners: spread over Admin's sales regions in their order (the first get the most: a share of 1, 1/2,
 * 1/3 …). Each gets its BDM from its region's Recruitment queue and its Admissions contact from the region's Admissions
 * queue lead (Admin's records). Most have a signed agreement; one in ten stopped sending applications (the dormant rule, Jovial 8 Dec).
 */
export function bulkRps(): BulkRp[] {
  if (made) return made;
  const r = rng(SEED);
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const users: User[] = sampleUsers();
  const queues: Queue[] = sampleQueues(users);
  const regions = partnerRegions(sampleRegions(queues), queues);
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? '';
  const weights = regions.map((_, i) => 1 / (i + 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map((w) => Math.floor((w / total) * BULK_RPS));
  // the rounding's leftover goes to the first regions
  for (let i = 0; counts.reduce((a, b) => a + b, 0) < BULK_RPS; i++) counts[i % counts.length]++;
  const used = new Set<string>();
  const out: BulkRp[] = [];
  const today = Date.now();
  regions.forEach((reg, ri) => {
    const rec = recruitmentQueueOf(reg.name, queues);
    const adm = queues.find((q) => q.id === reg.queue);
    const bdms = rec ? peopleOf(rec, queues).map(nameOf).filter(Boolean) : [];
    for (let k = 0; k < counts[ri]; k++) {
      const country = pick(reg.countries);
      const geo = countryByName(country);
      const [state, city] = PLACES[country] ? pick(PLACES[country]) : ((s) => [s, s])(geo?.states.length ? pick(geo.states) : country);
      let name = `${pick(AGENCY_WORDS[0])} ${pick(AGENCY_WORDS[1])}`;
      if (used.has(name)) name = `${name} ${city}`;
      used.add(name);
      const fl = namesFor(country);
      const person = `${pick(FIRST[fl])} ${pick(LAST[fl])}`;
      const domain = `${slug(name).replace(/-/g, '')}.com`;
      const dial = geo?.dial ?? '';
      const phone = `${dial} ${String(9_000_000_000 + Math.floor(r() * 899_999_999)).replace(/(\d{5})(\d{5})/, '$1 $2')}`;
      // signed up between 30 and 9 months ago: every one has worked with GSP for a while
      const since = iso(today - (270 + r() * 630) * DAY);
      // one in ten stopped sending applications about 200 days ago (Jovial, 8 Dec: the dormant rule makes them Dormant)
      const quiet = out.length % 10 === 7;
      const status: RpStatus = 'Active';
      const signed = iso(new Date(`${since}T12:00`).getTime() + (5 + Math.floor(r() * 20)) * DAY);
      const docs: RpDoc[] = ['Business registration certificate', 'Company profile', 'Owner’s ID', 'Business reference'].map((d) => ({ name: d, state: 'Verified', file: `${d.replace(/[^A-Za-z]+/g, '_')}.pdf` }));
      out.push({
        id: `rp-${slug(name)}`,
        code: `AG-${1100 + out.length}`,
        name,
        city,
        state,
        country,
        region: reg.name,
        status,
        since,
        ...(quiet ? { quietFrom: iso(today - 200 * DAY) } : {}),
        contact: { name: person, email: `${person.split(' ')[0].toLowerCase()}@${domain}`, phone },
        foundUs: pick(FOUND_US),
        bdm: bdms.length ? bdms[out.length % bdms.length] : nameOf(rec?.lead ?? ''),
        admissions: nameOf(adm?.lead ?? ''),
        masterPartner: 'None',
        docs,
        activity: [{ at: signed, what: 'Active' }, { at: since, what: 'Signed up' }],
      });
    }
  });
  return (made = out);
}
