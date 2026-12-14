// =====================================================================
// SYLLABUS DATA — taken ONLY from the official FPSC document:
// "Revised Syllabi for CSS Competitive Examination, CE-2016"
// (FPSC, Islamabad — updated 7 July 2015).
//
// Topic and subtopic wording below is copied from that document.
// Fields marked "est" (difficulty, hours) are STUDY ESTIMATES by the
// app, NOT official FPSC information. Where FPSC gives no marks for a
// section, the subject's 100 marks are split equally and the topic is
// flagged weightSource: "equal-split".
// =====================================================================

export const SOURCE = 'FPSC "Revised Syllabi for CSS Competitive Examination, CE-2016" (updated 7 July 2015)';
export const SYLLABUS_VERSION = 'fpsc-ce2016-v1';

// Helper to build topics. t(id, roman, title, marks|null, subtopics[])
const t = (id, ref, title, marks, subs = []) => ({ id, ref, title, marks, subs });

export const COMPULSORY = [
  {
    id: 'ESSAY', code: 1, name: 'English Essay', short: 'Essay', marks: 100, pages: 'p. 4',
    color: '#f472b6', icon: '✍️', estHours: 120, difficulty: 'High',
    intro: 'Candidates will be required to write one or more Essay in English. A wide choice of topics will be given.',
    topics: [
      t('ESSAY-1', 'Essay', 'English Essay (one or more essays from a wide choice of topics)', null, [
        'Comprehensive and research based knowledge on a selected topic',
        'Articulation and expression',
        'Technical treatment of the style of English Essay writing',
      ]),
    ],
  },
  {
    id: 'PRECIS', code: 2, name: 'English (Précis & Composition)', short: 'Précis', marks: 100, pages: 'pp. 5–6',
    color: '#a78bfa', icon: '📘', estHours: 150, difficulty: 'High',
    intro: "Tests the candidate's abilities to handle Précis Writing, Reading Comprehension, Sentence Structuring, Translation, Grammar and Vocabulary.",
    topics: [
      t('PRE-I', 'I', 'Précis Writing', 20, ['Précising the text (15 marks)', 'Suggesting an appropriate title (5 marks)']),
      t('PRE-II', 'II', 'Reading Comprehension', 20, ['Passage followed by five questions, each carrying 4 marks']),
      t('PRE-III', 'III', 'Grammar and Vocabulary', 20, ['Tense', 'Articles', 'Prepositions', 'Conjunctions', 'Punctuation', 'Phrasal Verbs', 'Synonyms and Antonyms']),
      t('PRE-IV', 'IV', 'Sentence Correction', 10, ['Correcting structural flaws in grammar', 'Correction of punctuation marks']),
      t('PRE-V', 'V', 'Grouping of Words', 10, ['Grouping words in pairs of similar or opposite meaning']),
      t('PRE-VI', 'VI', 'Pairs of Words', 10, ['Explaining the difference in meaning of commonly confused word pairs and using them in sentences']),
      t('PRE-VII', 'VII', 'Translation', 10, ['Translating short Urdu sentences (structural composition, significant terms, figurative/idiomatic expressions) into English']),
    ],
  },
  {
    id: 'GSA', code: 3, name: 'General Science & Ability', short: 'GSA', marks: 100, pages: 'pp. 7–9',
    color: '#34d399', icon: '🔬', estHours: 120, difficulty: 'Medium',
    intro: 'Part-I General Science (60 marks) and Part-II General Ability (40 marks).',
    topics: [
      t('GSA-I', 'Part-I · I', 'Physical Sciences', null, [
        'Constituents and Structure: Universe, Galaxy, Light Year, Solar System, Sun, Earth, Astronomical System of Units',
        'Process of Nature: Solar and Lunar Eclipses, Rotation and Revolution, Weather Variables (Global Temperature, Pressure, Circulation, Precipitation, Humidity) and Weather Variations',
        'Natural Hazards and Disasters: Earthquake, Volcanic Eruption, Tsunami, Floods, Avalanche, Travelling Cyclone (Tropical Cyclone, Middle Latitude Cyclone and Tornadoes), Drought, Wildfire, Urban Fire; Disaster Risk Management',
        'Energy Resources: Sources of Energy (Renewable i.e. LED Energy, Solar Energy, Wind Energy and Non-Renewable); Energy conservation and its sustainable use',
        'Atomic Structure, Chemical Bonding, Electromagnetic Radiations',
        'Modern Materials/Chemicals: Ceramics, Plastics, Semiconductors, Antibiotics, Vaccines, Fertilizers, Pesticides',
      ]),
      t('GSA-II', 'Part-I · II', 'Biological Sciences', null, [
        'The Basis of Life: Cell Structures and Functions (Subcellular Organelles such as Nucleus, Mitochondria and Ribosomes)',
        'Biomolecules: Proteins, Lipids, Carbohydrates and Enzymes',
        'Plant and Animal Kingdom: a brief survey to pinpoint similarities and diversities in nature',
        'A Brief Account of Human Physiology',
        'Common Diseases and Epidemics: Polio, Diarrhea, Malaria, Hepatitis, Dengue — their Causes and Prevention',
        'New Model Concept of Producing Bio Fuel Method',
      ]),
      t('GSA-III', 'Part-I · III', 'Environmental Science', null, [
        'Environment: Atmosphere (Layered Structure and Composition), Hydrosphere (Water Cycle, Major Water Compartments), Biosphere (Major Biomes), Lithosphere (Minerals and Rocks, Rock Types, Plate Tectonics)',
        'Atmospheric Pollution: Types, Sources, Causes and effects of major air pollutants (COx, Particulate Matter, NOx, SOx, Tropospheric Ozone, Volatile Organic Compounds, Dioxins); Regional and Global air pollution issues (Acid-rain, Ozone Depletion, Greenhouse Effect and Global Warming); International agreements on air pollution control (Montreal Protocol and Kyoto Protocol)',
        'Water Pollution: Types, sources, causes and effects of major water pollutants (Synthetic Organic Chemicals, Oxygen Demanding Wastes, Plant Nutrients, Thermal Pollution, Infectious Agents, Sediments, Radioactivity, Heavy Metals and Acids); Drinking water quality and standards',
        'Land Pollution: Solid waste management and disposal',
        'Role of Remote Sensing and GIS in Environmental Science',
        'Population Planning',
      ]),
      t('GSA-IV', 'Part-I · IV', 'Food Science', null, [
        'Concept of Balanced Diet: Vitamins, Carbohydrates, Protein, Fats and Oil, Minerals, Fiber',
        'Quality of Food: Bioavailability of Nutrients, Appearance, Texture, Flavor, Quality of Packed and Frozen Food, Food Additives, Preservatives and Antioxidants',
        'Food Deterioration and its Control: Causes of Food Deterioration, Adulteration, Food Preservation',
      ]),
      t('GSA-V', 'Part-I · V', 'Information Technology', null, [
        'Computer (Hardware & Software Fundamentals); I/O Processing and data storage, Networking & Internet Standards, Application and business Software, Social Media Websites, Information Systems, Fundamentals of artificial intelligence',
        'Telecommunications: Basics of Wireless Communication (Mobile, Satellite, Surveillance and GPS, Fiber Optic etc.)',
      ]),
      t('GSA-VI', 'Part-II · VI', 'Quantitative Ability/Reasoning', null, [
        'Basic Mathematical Skills',
        'Concepts and ability to reason quantitatively and solve problems in a quantitative setting',
        'Basic Arithmetic, Algebra and Geometry (Average, Ratios, Rates, Percentage, Angles, Triangles, Sets, Remainders, Equations, Symbols, Rounding of Numbers, Random Sampling)',
      ]),
      t('GSA-VII', 'Part-II · VII', 'Logical Reasoning and Analytical Reasoning/Ability', null, [
        'Logical Reasoning',
        'Analytical Reasoning/Ability',
      ]),
      t('GSA-VIII', 'Part-II · VIII', 'Mental Abilities', null, [
        'Mental Abilities Scales that measure specific constructs such as verbal, mechanical, numerical and social ability',
      ]),
    ],
    // Official split: Part-I = 60 marks over units I–V, Part-II = 40 marks over VI–VIII.
    partMarks: { 'GSA-I': 12, 'GSA-II': 12, 'GSA-III': 12, 'GSA-IV': 12, 'GSA-V': 12, 'GSA-VI': 40 / 3, 'GSA-VII': 40 / 3, 'GSA-VIII': 40 / 3 },
  },
  {
    id: 'CA', code: 4, name: 'Current Affairs', short: 'Current Affairs', marks: 100, pages: 'pp. 10–11',
    color: '#fbbf24', icon: '🌍', estHours: 100, difficulty: 'Medium-High',
    intro: 'Candidates will be expected to display such general knowledge of history, politics and International Affairs, as deemed necessary to interpret current affairs.',
    topics: [
      t('CA-I', 'I', "Pakistan's Domestic Affairs", 20, ['Political', 'Economic', 'Social']),
      t('CA-II', 'II', "Pakistan's External Affairs", 40, [
        "Pakistan's relations with its Neighbors (India, China, Afghanistan, Russia)",
        "Pakistan's relations with the Muslim World (Iran, Saudi Arabia, Indonesia, Turkey)",
        "Pakistan's relations with the United States",
        "Pakistan's relations with Regional and International Organizations (UN, SAARC, ECO, OIC, WTO, GCC)",
      ]),
      t('CA-III', 'III', 'Global Issues', 40, [
        'International Security', 'International Political Economy', 'Human Rights',
        'Environment: Global Warming, Kyoto Protocol, Copenhagen Accord',
        'Population: world population trends, world population policies',
        'Terrorism and Counter Terrorism', 'Global Energy Politics',
        'Nuclear Proliferation and Nuclear Security', 'Nuclear Politics in South Asia',
        'International Trade (Doha Development Round and Bali Package)',
        'Cooperation and Competition in Arabian Sea, Indian and Pacific Oceans',
        'Millennium Development Goals, Current Status', 'Globalization',
        'Middle East Crisis', 'Kashmir Issue', 'Palestine Issue',
      ]),
    ],
  },
  {
    id: 'PA', code: 5, name: 'Pakistan Affairs', short: 'Pak Affairs', marks: 100, pages: 'pp. 12–14',
    color: '#22d3ee', icon: '🇵🇰', estHours: 110, difficulty: 'Medium',
    intro: 'Twenty-eight topic areas. FPSC gives no marks split, so each topic carries an equal share of 100 marks.',
    topics: [
      t('PA-I', 'I', 'Ideology of Pakistan', null, [
        'Definition and elucidation',
        'Historical aspects: Muslim rule in the Sub-Continent, its downfall and efforts for Renaissance',
        'Movements for reforms: Shaikh Ahmad Sarhindi, Shah Waliullah, Sayyid Ahmad Shaheed, Aligarh, Deoband, Nadwah, and other educational institutions — Sindh Madrassah and Islamia College Peshawar',
        'Ideology of Pakistan in the light of Speeches and statements of Allama Iqbal and Quaid-i-Azam Muhammad Ali Jinnah',
      ]),
      t('PA-II', 'II', 'Land and People of Pakistan', null, [
        'Geography', 'Society', 'Natural resources', 'Agriculture', 'Industry',
        'Education (characteristics, trends and problems)',
      ]),
      t('PA-III', 'III', 'Pakistan and Changing Regional Apparatus', null),
      t('PA-IV', 'IV', 'Nuclear Program of Pakistan, its Safety and Security; International Concerns', null),
      t('PA-V', 'V', 'Regional Cooperation Organizations (SAARC, ECO, SCO) and the Role of Pakistan', null),
      t('PA-VI', 'VI', 'Civil-Military Relations in Pakistan', null),
      t('PA-VII', 'VII', 'Economic Challenges in Pakistan', null),
      t('PA-VIII', 'VIII', 'Non-Traditional Security Threats in Pakistan: Role of Non-State Actors', null),
      t('PA-IX', 'IX', "Pakistan's Role in the Region", null),
      t('PA-X', 'X', 'The Palestine Issue', null),
      t('PA-XI', 'XI', 'Changing Security Dynamics for Pakistan: Challenges to National Security of Pakistan', null),
      t('PA-XII', 'XII', 'Political Evolution Since 1971', null),
      t('PA-XIII', 'XIII', 'Pakistan and US War on Terror', null),
      t('PA-XIV', 'XIV', 'Foreign Policy of Pakistan Post 9/11', null),
      t('PA-XV', 'XV', 'Evolution of Democratic System in Pakistan', null),
      t('PA-XVI', 'XVI', 'Ethnic Issues and National Integration', null),
      t('PA-XVII', 'XVII', 'Hydro Politics; Water Issues in Domestic and Regional Context', null),
      t('PA-XVIII', 'XVIII', "Pakistan's National Interest", null),
      t('PA-XIX', 'XIX', 'Challenges to Sovereignty', null),
      t('PA-XX', 'XX', "Pakistan's Energy Problems and their Effects", null),
      t('PA-XXI', 'XXI', "Pakistan's Relations with Neighbors excluding India", null),
      t('PA-XXII', 'XXII', 'Pakistan and India Relations Since 1947', null),
      t('PA-XXIII', 'XXIII', 'The Kashmir Issue', null),
      t('PA-XXIV', 'XXIV', 'The war in Afghanistan since 1979 and its impact on, and challenges to Pakistan in the Post 2014 era', null),
      t('PA-XXV', 'XXV', 'Proxy Wars: Role of External Elements', null),
      t('PA-XXVI', 'XXVI', 'Economic Conditions of Pakistan, the Most Recent Economic Survey, the Previous and Current Budgets, and the Problems and Performance of Major Sectors of Economy', null),
      t('PA-XXVII', 'XXVII', 'The Recent Constitutional and Legal Debates, the Latest Constitutional Amendments and Important Legislations, Legal Cases and the Role of Higher Courts', null),
      t('PA-XXVIII', 'XXVIII', 'The Prevailing Social Problems of Pakistan and the Strategies to Deal with Them: Poverty, Education, Health and Sanitation', null),
    ],
  },
  {
    id: 'IS', code: 6, name: 'Islamic Studies', short: 'Islamiat', marks: 100, pages: 'pp. 15–19',
    color: '#4ade80', icon: '🕌', estHours: 80, difficulty: 'Low-Medium',
    intro: 'Answered in English or Urdu only (FPSC Note-4).',
    topics: [
      t('IS-I', 'I', 'Introduction to Islam', null, [
        'Concept of Islam', 'Importance of Din in Human Life', 'Difference between Din and Religion',
        'Distinctive Aspects of Islam',
        'Islamic Beliefs & its Impact on Individual & Society and the Fundamentals of Islam',
        'Islamic Worships: Spiritual, Moral and Social Impact',
      ]),
      t('IS-II', 'II', 'Study of Sirah of the Prophet Muhammad (PBUH) as Role Model', null, [
        'Individual', 'Diplomat', 'Educator', 'Military Strategist', 'Peace Maker',
      ]),
      t('IS-III', 'III', 'Human Rights & Status of Woman in Islam', null, [
        'Human Rights and Status of Woman in Islam', 'Dignity of Men and Women',
      ]),
      t('IS-IV', 'IV', 'Islamic Civilization and Culture', null, [
        'Meanings and the Vital Elements',
        'Role of Civilization in Development of Human Personality and Community',
        'Characteristics of Islamic Civilization (Tawhid, Self-purification, Dignity of Man, Equality, Social Justice, Moral Values, Tolerance, Rule of Law)',
      ]),
      t('IS-V', 'V', 'Islam and the World', null, [
        'Impact of Islamic Civilization on the West and Vice Versa', 'The Role of Islam in the Modern World',
        'Muslim World and the Contemporary Challenges', 'Rise of Extremism',
      ]),
      t('IS-VI', 'VI', 'Public Administration and Governance in Islam', null, [
        'Concept of Public Administration in Islam', 'Quranic Guidance on Good Governance',
        "Concept of Governance and its Applications in the light of Qur'an, Sunnah and Fiqh",
        'Governance Structure in Islam (Shura, Legislation, Sources of Islamic Law)',
        'Governance under Pious Khilafat',
        'Particular letters of Hazrat Umar (R.A) and Hazrat Ali (R.A) to different Authority',
        'Responsibilities of Civil Servants', 'System of Accountability (hisbah) in Islam',
      ]),
      t('IS-VII', 'VII', 'Islamic Code of Life', null, [
        'Salient Features of Islamic System',
        'Social System, Political System, Economic System, Judicial System, Administrative System',
        'Procedure of Ijma and Ijtihad',
      ]),
    ],
  },
];

// ---------------------------------------------------------------------
// OPTIONAL SUBJECTS — official scheme (codes 11–55), FPSC pp. 1–3.
// All start in "Exploring". Their topic syllabi are imported only when
// the user finalizes a subject (Stage 4).
// ---------------------------------------------------------------------
export const OPTIONAL_GROUPS = [
  { group: 'I', rule: 'To select one subject of 200 marks only', maxMarks: 200, maxSubjects: 1 },
  { group: 'II', rule: 'To select subject(s) of 200 marks only', maxMarks: 200, maxSubjects: null },
  { group: 'III', rule: 'To select one subject of 100 marks only', maxMarks: 100, maxSubjects: 1 },
  { group: 'IV', rule: 'To select one subject of 100 marks only', maxMarks: 100, maxSubjects: 1 },
  { group: 'V', rule: 'To select one subject of 100 marks only', maxMarks: 100, maxSubjects: 1 },
  { group: 'VI', rule: 'To select one subject of 100 marks only', maxMarks: 100, maxSubjects: 1 },
  { group: 'VII', rule: 'To select one subject of 100 marks only', maxMarks: 100, maxSubjects: 1 },
];

const o = (code, name, marks, group) => ({ code, name, marks, group });
export const OPTIONAL = [
  o(11, 'Accountancy & Auditing', 200, 'I'), o(12, 'Economics', 200, 'I'), o(13, 'Computer Science', 200, 'I'),
  o(14, 'Political Science', 200, 'I'), o(15, 'International Relations', 200, 'I'),
  o(16, 'Physics', 200, 'II'), o(17, 'Chemistry', 200, 'II'), o(18, 'Applied Mathematics', 100, 'II'),
  o(19, 'Pure Mathematics', 100, 'II'), o(20, 'Statistics', 100, 'II'), o(21, 'Geology', 100, 'II'),
  o(22, 'Business Administration', 100, 'III'), o(23, 'Public Administration', 100, 'III'),
  o(24, 'Governance & Public Policies', 100, 'III'), o(25, 'Town Planning & Urban Management', 100, 'III'),
  o(26, 'History of Pakistan & India', 100, 'IV'), o(27, 'Islamic History & Culture', 100, 'IV'),
  o(28, 'British History', 100, 'IV'), o(29, 'European History', 100, 'IV'), o(30, 'History of USA', 100, 'IV'),
  o(31, 'Gender Studies', 100, 'V'), o(32, 'Environmental Sciences', 100, 'V'), o(33, 'Agriculture & Forestry', 100, 'V'),
  o(34, 'Botany', 100, 'V'), o(35, 'Zoology', 100, 'V'), o(36, 'English Literature', 100, 'V'), o(37, 'Urdu Literature', 100, 'V'),
  o(38, 'Law', 100, 'VI'), o(39, 'Constitutional Law', 100, 'VI'), o(40, 'International Law', 100, 'VI'),
  o(41, 'Muslim Law & Jurisprudence', 100, 'VI'), o(42, 'Mercantile Law', 100, 'VI'), o(43, 'Criminology', 100, 'VI'),
  o(44, 'Philosophy', 100, 'VI'),
  o(45, 'Journalism & Mass Communication', 100, 'VII'), o(46, 'Psychology', 100, 'VII'), o(47, 'Geography', 100, 'VII'),
  o(48, 'Sociology', 100, 'VII'), o(49, 'Anthropology', 100, 'VII'), o(50, 'Punjabi', 100, 'VII'), o(51, 'Sindhi', 100, 'VII'),
  o(52, 'Pashto', 100, 'VII'), o(53, 'Balochi', 100, 'VII'), o(54, 'Persian', 100, 'VII'), o(55, 'Arabic', 100, 'VII'),
];

export const EXAM_NOTES = [
  'Subjects carrying 200 marks have two papers of 100 marks each; 100-mark subjects have one paper. Each paper is 3 hours. (Note-2)',
  'Islamic Studies is answered in English or Urdu only; all other papers in English unless directed otherwise. (Note-4)',
  'Note-3 (20 MCQs per paper) is stated "for CE-2016" — verify the current pattern with FPSC before relying on it.',
];

// ---------------------------------------------------------------------
// Flatten into "study units": a subtopic, or a topic that has none.
// weight = share of subject marks (official where given, else equal split).
// ---------------------------------------------------------------------
export function buildUnits() {
  const units = [];
  for (const s of COMPULSORY) {
    const n = s.topics.length;
    for (const tp of s.topics) {
      let tMarks, src;
      if (tp.marks != null) { tMarks = tp.marks; src = 'official'; }
      else if (s.partMarks && s.partMarks[tp.id] != null) { tMarks = s.partMarks[tp.id]; src = 'part-split'; }
      else { tMarks = s.marks / n; src = 'equal-split'; }
      const subs = tp.subs.length ? tp.subs : [null];
      subs.forEach((sub, i) => {
        const w = tMarks / subs.length;
        units.push({
          id: sub == null ? tp.id : `${tp.id}-${i + 1}`,
          subject: s.id, topicId: tp.id, topicRef: tp.ref, topic: tp.title,
          title: sub ?? tp.title, weight: w, weightSource: src,
          estHours: +(s.estHours * w / s.marks).toFixed(1),
          difficulty: s.difficulty,
          ref: `${s.name} ${s.pages}, ${tp.ref}`,
        });
      });
    }
  }
  return units;
}
