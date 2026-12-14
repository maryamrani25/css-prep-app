// Related topic groups (Step 2). Units in one group overlap across papers,
// so they are studied in the same week. Built only from official syllabus units;
// no new topics are added. A unit can be in more than one group.

const RAW = [
 ['Kashmir and Pakistan–India', 'CA-III-15 PA-XXIII PA-XXII CA-II-1 CA-III-9'],
 ['Palestine and the Middle East', 'CA-III-16 PA-X CA-III-14 CA-II-2 IS-V-3'],
 ['Afghanistan, terrorism and extremism', 'PA-XXIV PA-XIII PA-XIV CA-III-6 PA-VIII PA-XXV IS-V-4'],
 ['Nuclear issues', 'PA-IV CA-III-8 CA-III-9'],
 ['Pakistan–US relations', 'CA-II-3 PA-XIII PA-XIV'],
 ['Neighbours and the region', 'CA-II-1 PA-XXI PA-III PA-IX CA-III-11'],
 ['Regional and international organisations', 'CA-II-4 PA-V CA-III-10'],
 ['National security and sovereignty', 'CA-III-1 PA-XI PA-XIX PA-XVIII PA-VIII'],
 ['Economy of Pakistan and the world', 'CA-I-2 PA-VII PA-XXVI CA-III-2 CA-III-10 CA-III-13 PA-II-4 PA-II-5'],
 ['Energy', 'PA-XX CA-III-7 GSA-I-4 PA-II-3'],
 ['Water and geography of Pakistan', 'PA-XVII PA-II-1 GSA-III-3 GSA-III-1'],
 ['Climate change and pollution', 'CA-III-4 GSA-III-2 GSA-III-1 GSA-III-4 GSA-I-3'],
 ['Population, society and development', 'CA-III-5 GSA-III-6 PA-XXVIII CA-I-3 PA-II-2 PA-II-6 CA-III-12'],
 ['Politics, democracy and the constitution', 'CA-I-1 PA-VI PA-XII PA-XV PA-XXVII PA-XVI'],
 ['Human rights and women', 'CA-III-3 IS-III-1 IS-III-2'],
 ['Governance and civil service in Islam', 'IS-VI-1 IS-VI-2 IS-VI-3 IS-VI-4 IS-VI-5 IS-VI-6 IS-VI-7 IS-VI-8 IS-VII-2'],
 ['Islamic civilization, the West and the modern world', 'IS-IV-1 IS-IV-2 IS-IV-3 IS-V-1 IS-V-2 PA-I-2'],
 ['Ideology of Pakistan and basics of Islam', 'PA-I-1 PA-I-3 PA-I-4 IS-I-1 IS-I-2 IS-I-3 IS-I-4 IS-I-5'],
 ['Sirah, worship and Islamic code of life', 'IS-II-1 IS-II-2 IS-II-3 IS-II-4 IS-II-5 IS-I-6 IS-VII-1 IS-VII-3'],
 ['Health, food and the human body', 'GSA-II-4 GSA-II-5 GSA-II-2 GSA-IV-1 GSA-IV-2 GSA-IV-3'],
 ['Life sciences', 'GSA-II-1 GSA-II-2 GSA-II-3 GSA-II-6'],
 ['Universe, physics and materials', 'GSA-I-1 GSA-I-2 GSA-I-5 GSA-I-6'],
 ['Computer basics (GSA IT + CS)', 'GSA-V-1 CS-P1-I-1 CS-P1-I-2 CS-P1-I-4 CS-P1-I-5 CS-P2-I-1'],
 ['Networks and telecom', 'GSA-V-2 CS-P1-I-6 CS-P2-II-1 CS-P2-II-2 CS-P2-II-3 CS-P2-II-4'],
 ['Cyber security, ethics and encryption', 'CS-P1-I-7 CS-P1-I-8 CS-P2-II-5 CS-P2-IV-4 CS-P1-IV-5'],
 ['Satellites, GPS, remote sensing and images', 'GSA-V-2 GSA-III-5 CS-P2-V-1 CS-P2-V-2'],
 ['Number systems and arithmetic', 'CS-P1-I-3 CS-P2-I-5 GSA-VI-1 GSA-VI-3'],
 ['Reasoning and algorithms', 'GSA-VII-1 GSA-VII-2 GSA-VI-2 GSA-VIII-1 CS-P1-IV-1 CS-P1-IV-2'],
 ['Programming, OOP and data structures', 'CS-P1-II-1 CS-P1-II-2 CS-P1-II-3 CS-P1-II-4 CS-P1-III-1 CS-P1-III-2 CS-P1-III-3 CS-P1-IV-3 CS-P1-IV-4'],
 ['Compilers and machine level', 'CS-P1-VI-1 CS-P1-VI-2 CS-P1-VI-3 CS-P1-VI-4 CS-P2-I-2 CS-P2-I-3 CS-P2-I-7'],
 ['Memory, processors and operating systems', 'CS-P2-I-4 CS-P2-I-6 CS-P2-I-8 CS-P2-III-1 CS-P2-III-2 CS-P2-III-3 CS-P2-III-4'],
 ['Software and web engineering', 'CS-P1-V-1 CS-P1-V-2 CS-P1-V-3 CS-P1-V-4 CS-P1-I-9 CS-P2-VI-1 CS-P2-VI-2 CS-P2-VI-3'],
 ['Web development and databases', 'CS-P2-VI-4 CS-P2-VI-5 CS-P2-VI-6 CS-P2-VI-7 CS-P2-IV-1 CS-P2-IV-2 CS-P2-IV-3'],
 ['Image processing', 'CS-P2-V-3 CS-P2-V-4 CS-P2-V-5'],
 ['Grammar and sentence correction', 'PRE-III-1 PRE-III-2 PRE-III-3 PRE-III-4 PRE-III-5 PRE-IV-1 PRE-IV-2'],
 ['Vocabulary (newspaper word notebook)', 'PRE-III-6 PRE-III-7 PRE-V-1 PRE-VI-1 PRE-VII-1'],
 ['Reading, précis and essay writing', 'PRE-I-1 PRE-I-2 PRE-II-1 ESSAY-1-1 ESSAY-1-2 ESSAY-1-3'],
];
export const GROUPS = RAW.map(([name, ids], i) => ({ n: i + 1, name, units: ids.split(' ') }));
const BY = new Map();
for (const g of GROUPS) for (const id of g.units) { if (!BY.has(id)) BY.set(id, []); BY.get(id).push(g); }
export const groupsOf = id => BY.get(id) || [];
// Units related to this one (same group, other units), without repeats.
export const relatedOf = id => [...new Set(groupsOf(id).flatMap(g => g.units))].filter(x => x !== id);
