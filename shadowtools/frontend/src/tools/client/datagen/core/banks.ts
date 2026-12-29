/* Shared synthetic data banks (names, places, companies, words, health terms). Entries are "en|native" pairs where a second form exists. */

export type Loc = "en" | "kh" | "zh" | "ja" | "ko";
export const LOCALES: readonly Loc[] = ["en", "kh", "zh", "ja", "ko"];

const L = (s: string): string[] => s.split(",").map((x) => x.trim());

// ---- personal names ("roman|native")
export const NAMES: Record<Loc, { male: string[]; female: string[]; last: string[]; middle: string[] }> = {
  en: {
    male: L(
      "James,John,Robert,Michael,William,David,Richard,Joseph,Thomas,Daniel,Matthew,Anthony,Mark,Steven,Paul,Andrew,Joshua,Kevin,Brian,George,Edward,Samuel,Henry,Oliver,Lucas",
    ),
    female: L(
      "Mary,Patricia,Jennifer,Linda,Elizabeth,Barbara,Susan,Jessica,Sarah,Karen,Nancy,Emily,Laura,Anna,Sophia,Olivia,Grace,Hannah,Chloe,Emma,Alice,Julia,Lily,Ruby,Amelia",
    ),
    last: L(
      "Smith,Johnson,Williams,Brown,Jones,Garcia,Miller,Davis,Wilson,Anderson,Taylor,Thomas,Moore,Martin,Jackson,Thompson,White,Harris,Clark,Lewis,Walker,Hall,Allen,Young,King,Wright,Scott,Green,Baker,Adams",
    ),
    middle: L("Lee,Ann,Marie,James,Grace,Rose,Jay,Lynn,Paul,Joy,Mae,Ray,Kay,Jean,Blake"),
  },
  kh: {
    male: L(
      "Sokha|សុខា,Dara|ដារ៉ា,Vireak|វីរៈ,Sovann|សុវណ្ណ,Rithy|រិទ្ធី,Chhay|ឆាយ,Pisey|ពិសី,Vuthy|វុទ្ធី,Samnang|សំណាង,Bunthoeun|ប៊ុនធឿន,Kosal|កុសល,Piseth|ពិសិដ្ឋ,Ratha|រដ្ឋា,Sambath|សម្បត្តិ,Veasna|វាសនា,Chanthou|ច័ន្ទថៃ,Makara|មករា,Sophea|សុភា,Narith|នរិទ្ធ,Visal|វិសាល",
    ),
    female: L(
      "Srey Pich|ស្រីពេជ្រ,Sopheak|សុភ័ក្ត្រ,Chantrea|ចន្ទ្រា,Sreyneath|ស្រីនាត,Kolap|កុលាប,Maly|ម៉ាលី,Sreymom|ស្រីមុំ,Davy|ដាវី,Rotha|រដ្ឋា,Bopha|បុប្ផា,Sokunthea|សុគន្ធា,Channary|ច័ន្ទនារី,Thida|ធីតា,Vanny|វណ្ណី,Leakhena|លក្ខិណា,Sreyleak|ស្រីលក្ខណ៍,Pheakdey|ភក្តី,Soriya|សូរិយា,Chenda|ចិន្តា,Dalin|ដាលីន",
    ),
    last: L(
      "Sok|សុខ,Chan|ចាន់,Chea|ជា,Heng|ហេង,Ly|លី,Meas|មាស,Kim|គឹម,Sreng|ស្រេង,Chhun|ឈុន,Pov|ពៅ,Keo|កែវ,Seng|សេង,Vann|វ៉ាន់,Phan|ផាន,Nhem|ញឹម,Mao|ម៉ៅ,Touch|ទូច,Yim|ឃឹម,Hout|ហួត,Chhim|ឈឹម,Ouk|ឧក,Kong|គង់,Prak|ប្រាក់,Neang|នាង",
    ),
    middle: L("Vann|វណ្ណ,Rith|រិទ្ធ,Sopheap|សុភាព,Chanra|ចន្ទ្រា,Sary|សារី,Bun|ប៊ុន,Rattana|រតនា,Thy|ធី"),
  },
  zh: {
    male: L("Wei|伟,Jun|俊,Hao|浩,Lei|磊,Ming|明,Jian|建,Tao|涛,Chen|晨,Yang|阳,Bo|博,Kai|凯,Peng|鹏,Hui|辉,Gang|刚,Lin|林"),
    female: L("Fang|芳,Min|敏,Jing|静,Li|丽,Yan|燕,Xia|霞,Mei|梅,Ying|莹,Xin|欣,Na|娜,Qing|晴,Yu|雨,Ling|玲,Hong|红,Shan|珊"),
    last: L(
      "Wang|王,Li|李,Zhang|张,Liu|刘,Chen|陈,Yang|杨,Huang|黄,Zhao|赵,Wu|吴,Zhou|周,Xu|徐,Sun|孙,Ma|马,Zhu|朱,Hu|胡,Guo|郭,He|何,Lin|林,Luo|罗,Gao|高",
    ),
    middle: L("Zi|子,Wen|文,Yu|宇,Jia|嘉"),
  },
  ja: {
    male: L(
      "Haruto|陽翔,Ren|蓮,Sota|颯太,Yuto|悠斗,Takumi|匠,Kaito|海斗,Riku|陸,Daiki|大輝,Hiroshi|博,Kenji|健二,Takeshi|武,Shota|翔太,Naoki|直樹,Ryo|亮,Akira|明",
    ),
    female: L(
      "Yui|結衣,Hina|陽菜,Sakura|桜,Aoi|葵,Mio|美緒,Rin|凛,Yuna|優奈,Miyu|美優,Haruka|遥,Kana|花奈,Emi|恵美,Mai|舞,Nanami|七海,Saki|咲,Airi|愛理",
    ),
    last: L(
      "Sato|佐藤,Suzuki|鈴木,Takahashi|高橋,Tanaka|田中,Watanabe|渡辺,Ito|伊藤,Yamamoto|山本,Nakamura|中村,Kobayashi|小林,Kato|加藤,Yoshida|吉田,Yamada|山田,Sasaki|佐々木,Matsumoto|松本,Inoue|井上",
    ),
    middle: L("Ichi|一,Ken|健,Mei|芽"),
  },
  ko: {
    male: L(
      "Minjun|민준,Seojun|서준,Doyun|도윤,Haneul|하늘,Jiho|지호,Junseo|준서,Hyun|현,Jaewon|재원,Sungmin|성민,Taeyang|태양,Woojin|우진,Seungho|승호,Jinwoo|진우,Dongwook|동욱,Yejun|예준",
    ),
    female: L(
      "Seoyeon|서연,Jiwoo|지우,Haeun|하은,Sua|수아,Yuna|유나,Minseo|민서,Chaewon|채원,Jiyoon|지윤,Soyeon|소연,Eunji|은지,Yerin|예린,Hyewon|혜원,Nayoung|나영,Dahyun|다현,Somi|소미",
    ),
    last: L("Kim|김,Lee|이,Park|박,Choi|최,Jung|정,Kang|강,Cho|조,Yoon|윤,Jang|장,Lim|임,Han|한,Oh|오,Seo|서,Shin|신,Kwon|권"),
    middle: L("Min|민,Seo|서,Ji|지,Hyun|현"),
  },
};

export const NATIONALITIES = L(
  "Cambodian|ខ្មែរ,Thai|ថៃ,Vietnamese|វៀតណាម,Chinese|ចិន,Japanese|ជប៉ុន,Korean|កូរ៉េ,American|អាមេរិក,British|អង់គ្លេស,French|បារាំង,Australian|អូស្ត្រាលី,German|អាល្លឺម៉ង់,Singaporean|សិង្ហបុរី,Malaysian|ម៉ាឡេស៊ី,Indian|ឥណ្ឌា,Canadian|កាណាដា",
);
export const OCCUPATIONS = L(
  "Teacher|គ្រូបង្រៀន,Engineer|វិស្វករ,Doctor|វេជ្ជបណ្ឌិត,Nurse|គិលានុបដ្ឋាយិកា,Accountant|គណនេយ្យករ,Farmer|កសិករ,Driver|អ្នកបើកបរ,Designer|អ្នករចនា,Software Developer|អ្នកអភិវឌ្ឍកម្មវិធី,Lawyer|មេធាវី,Shopkeeper|ម្ចាស់ហាង,Chef|ចុងភៅ,Tour Guide|មគ្គុទេសក៍ទេសចរណ៍,Banker|បុគ្គលិកធនាគារ,Journalist|អ្នកសារព័ត៌មាន,Electrician|អគ្គិសនីករ,Photographer|ជាងថតរូប,Student|និស្សិត,Pharmacist|ឱសថការី,Architect|ស្ថាបត្យករ",
);
export const JOB_TITLES = L(
  "Software Engineer|វិស្វករកម្មវិធី,Project Manager|ប្រធានគម្រោង,Data Analyst|អ្នកវិភាគទិន្នន័យ,HR Officer|មន្ត្រីធនធានមនុស្ស,Sales Executive|មន្ត្រីលក់,Marketing Manager|ប្រធានទីផ្សារ,Accountant|គណនេយ្យករ,Customer Support Agent|ភ្នាក់ងារគាំទ្រអតិថិជន,DevOps Engineer|វិស្វករ DevOps,QA Engineer|វិស្វករធានាគុណភាព,Branch Manager|ប្រធានសាខា,Operations Lead|ប្រធានប្រតិបត្តិការ,Product Owner|ម្ចាស់ផលិតផល,UX Designer|អ្នករចនា UX,Finance Officer|មន្ត្រីហិរញ្ញវត្ថុ,Legal Counsel|ទីប្រឹក្សាច្បាប់,Procurement Officer|មន្ត្រីលទ្ធកម្ម,Administrative Officer|មន្ត្រីរដ្ឋបាល",
);
/** Job titles that belong to each department (English names). */
export const DEPT_TITLES: Record<string, string[]> = {
  "Human Resources": ["HR Officer"],
  Finance: ["Accountant", "Finance Officer"],
  Engineering: ["Software Engineer", "DevOps Engineer", "UX Designer", "Product Owner"],
  Sales: ["Sales Executive"],
  Marketing: ["Marketing Manager"],
  Operations: ["Operations Lead", "Project Manager", "Branch Manager"],
  "Customer Support": ["Customer Support Agent"],
  Legal: ["Legal Counsel"],
  Procurement: ["Procurement Officer"],
  IT: ["DevOps Engineer", "Data Analyst", "Software Engineer"],
  "Quality Assurance": ["QA Engineer"],
  Administration: ["Administrative Officer"],
};
export const GENDERS = L("male|ប្រុស,female|ស្រី");
export const BLOOD = L("A+,A-,B+,B-,AB+,AB-,O+,O-");
export const RELATIONS = L(
  "Mother|ម្តាយ,Father|ឪពុក,Spouse|ប្តី/ប្រពន្ធ,Brother|បងប្រុស/ប្អូនប្រុស,Sister|បងស្រី/ប្អូនស្រី,Son|កូនប្រុស,Daughter|កូនស្រី,Friend|មិត្តភក្តិ,Uncle|ពូ/មា,Aunt|មីង/មា",
);

// ---- places
export const PROVINCES = L(
  "Phnom Penh|ភ្នំពេញ,Banteay Meanchey|បន្ទាយមានជ័យ,Battambang|បាត់ដំបង,Kampong Cham|កំពង់ចាម,Kampong Chhnang|កំពង់ឆ្នាំង,Kampong Speu|កំពង់ស្ពឺ,Kampong Thom|កំពង់ធំ,Kampot|កំពត,Kandal|កណ្តាល,Koh Kong|កោះកុង,Kratie|ក្រចេះ,Mondulkiri|មណ្ឌលគិរី,Oddar Meanchey|ឧត្តរមានជ័យ,Pailin|ប៉ៃលិន,Preah Sihanouk|ព្រះសីហនុ,Preah Vihear|ព្រះវិហារ,Prey Veng|ព្រៃវែង,Pursat|ពោធិ៍សាត់,Ratanakiri|រតនគិរី,Siem Reap|សៀមរាប,Stung Treng|ស្ទឹងត្រែង,Svay Rieng|ស្វាយរៀង,Takeo|តាកែវ,Kep|កែប,Tboung Khmum|ត្បូងឃ្មុំ",
);
export const DISTRICTS = L(
  "Chamkar Mon|ចំការមន,Daun Penh|ដូនពេញ,Toul Kork|ទួលគោក,Sen Sok|សែនសុខ,Meanchey|មានជ័យ,Russey Keo|ឬស្សីកែវ,Chbar Ampov|ច្បារអំពៅ,Chroy Changvar|ជ្រោយចង្វារ,Kien Svay|កៀនស្វាយ,Bati|បាទី,Samraong|សំរោង,Angkor Chum|អង្គរជុំ,Prasat Bakong|ប្រាសាទបាគង,Ang Snuol|អង្គស្នួល,Mongkol Borei|មង្គលបូរី",
);
export const COMMUNES = L(
  "Boeng Keng Kang|បឹងកេងកង,Tuol Svay Prey|ទួលស្វាយព្រៃ,Phsar Thmei|ផ្សារថ្មី,Toul Tumpung|ទួលទំពូង,Chaktomuk|ចតុមុខ,Srah Chak|ស្រះចក,Wat Phnom|វត្តភ្នំ,Boeng Trabaek|បឹងត្របែក,Olympic|អូឡាំពិក,Phsar Kandal|ផ្សារកណ្តាល,Sala Kamreuk|សាលាកំរើក,Svay Dangkum|ស្វាយដង្គំ,Kok Chak|គោកចក,Slor Kram|ស្លក្រាម,Prek Pnov|ព្រែកព្នៅ,Stueng Meanchey|ស្ទឹងមានជ័យ",
);
export const VILLAGES = L(
  "Phum Kandal|ភូមិកណ្តាល,Phum Thmei|ភូមិថ្មី,Phum Krom|ភូមិក្រោម,Phum Leu|ភូមិលើ,Phum Samaki|ភូមិសាមគ្គី,Phum Prey|ភូមិព្រៃ,Phum Tuol|ភូមិទួល,Phum Sala|ភូមិសាលា,Phum Roka|ភូមិរកា,Phum Chrey|ភូមិជ្រៃ,Phum Trapeang|ភូមិត្រពាំង,Phum Svay|ភូមិស្វាយ",
);
export const KH_STREETS = L(
  "Norodom Blvd|មហាវិថីនរោត្តម,Sihanouk Blvd|មហាវិថីព្រះសីហនុ,Monivong Blvd|មហាវិថីមុនីវង្ស,Russian Blvd|មហាវិថីសហព័ន្ធរុស្ស៊ី,Kampuchea Krom Blvd|មហាវិថីកម្ពុជាក្រោម,Mao Tse Toung Blvd|មហាវិថីម៉ៅសេទុង,Samdech Pan Street|ផ្លូវសម្តេចប៉ាន់,Preah Sisowath Quay|ផ្លូវព្រះស៊ីសុវត្ថិ",
);
export const INTL_STREETS = L(
  "Main Street,Oak Avenue,Maple Road,Park Lane,Cedar Street,Elm Drive,Lakeview Road,Sunset Boulevard,Hill Street,River Road,Church Street,High Street,Station Road,Market Street,Garden Avenue",
);
export const CITIES = L(
  "Phnom Penh|ភ្នំពេញ,Siem Reap|សៀមរាប,Battambang|បាត់ដំបង,Sihanoukville|ក្រុងព្រះសីហនុ,Kampot|កំពត,Kep|កែប,Bangkok|បាងកក,Ho Chi Minh City|ហូជីមិញ,Singapore|សិង្ហបុរី,Tokyo|តូក្យូ,Seoul|សេអ៊ូល,Shanghai|សៀងហៃ,London|ឡុងដ៍,Paris|ប៉ារីស,New York|ញូវយ៉ក,Sydney|ស៊ីដនី,Berlin|ប៊ែរឡាំង,Toronto|តូរ៉ុនតូ",
);
export const STATES = L(
  "California,Texas,New York,Florida,Washington,Illinois,Ontario,Queensland,Bavaria,Tokyo Prefecture,Gyeonggi,Guangdong,Selangor,Bangkok Metropolis,Ho Chi Minh",
);

export interface Country {
  iso2: string;
  iso3: string;
  name: string;
  kh: string;
  call: string;
  continent: string;
  region: string;
  currency: string;
  tz: string;
  lat: number;
  lng: number;
}
const C = (a: string): Country => {
  // The IANA zone contains slashes itself, so latitude and longitude are read from the end.
  const parts = a.split("/");
  const [iso2, iso3, name, kh, call, continent, region, currency] = parts;
  const [lat, lng] = parts.slice(-2);
  return { iso2, iso3, name, kh, call, continent, region, currency, tz: parts.slice(8, -2).join("/"), lat: +lat, lng: +lng };
};
export const COUNTRIES: Country[] = [
  "KH/KHM/Cambodia/កម្ពុជា/855/Asia/South-eastern Asia/KHR/Asia/Phnom_Penh/11.55/104.92",
  "TH/THA/Thailand/ថៃ/66/Asia/South-eastern Asia/THB/Asia/Bangkok/13.75/100.5",
  "VN/VNM/Vietnam/វៀតណាម/84/Asia/South-eastern Asia/VND/Asia/Ho_Chi_Minh/21.03/105.85",
  "LA/LAO/Laos/ឡាវ/856/Asia/South-eastern Asia/LAK/Asia/Vientiane/17.97/102.6",
  "MY/MYS/Malaysia/ម៉ាឡេស៊ី/60/Asia/South-eastern Asia/MYR/Asia/Kuala_Lumpur/3.14/101.69",
  "SG/SGP/Singapore/សិង្ហបុរី/65/Asia/South-eastern Asia/SGD/Asia/Singapore/1.35/103.82",
  "CN/CHN/China/ចិន/86/Asia/Eastern Asia/CNY/Asia/Shanghai/39.9/116.4",
  "JP/JPN/Japan/ជប៉ុន/81/Asia/Eastern Asia/JPY/Asia/Tokyo/35.68/139.69",
  "KR/KOR/South Korea/កូរ៉េខាងត្បូង/82/Asia/Eastern Asia/KRW/Asia/Seoul/37.57/126.98",
  "IN/IND/India/ឥណ្ឌា/91/Asia/Southern Asia/INR/Asia/Kolkata/28.61/77.21",
  "AU/AUS/Australia/អូស្ត្រាលី/61/Oceania/Australia and New Zealand/AUD/Australia/Sydney/-33.87/151.21",
  "NZ/NZL/New Zealand/នូវែលសេឡង់/64/Oceania/Australia and New Zealand/NZD/Pacific/Auckland/-36.85/174.76",
  "GB/GBR/United Kingdom/ចក្រភពអង់គ្លេស/44/Europe/Northern Europe/GBP/Europe/London/51.51/-0.13",
  "FR/FRA/France/បារាំង/33/Europe/Western Europe/EUR/Europe/Paris/48.86/2.35",
  "DE/DEU/Germany/អាល្លឺម៉ង់/49/Europe/Western Europe/EUR/Europe/Berlin/52.52/13.4",
  "ES/ESP/Spain/អេស្ប៉ាញ/34/Europe/Southern Europe/EUR/Europe/Madrid/40.42/-3.7",
  "IT/ITA/Italy/អ៊ីតាលី/39/Europe/Southern Europe/EUR/Europe/Rome/41.9/12.5",
  "US/USA/United States/សហរដ្ឋអាមេរិក/1/Americas/Northern America/USD/America/New_York/38.9/-77.04",
  "CA/CAN/Canada/កាណាដា/1/Americas/Northern America/CAD/America/Toronto/45.42/-75.7",
  "BR/BRA/Brazil/ប្រេស៊ីល/55/Americas/South America/BRL/America/Sao_Paulo/-15.79/-47.88",
  "ZA/ZAF/South Africa/អាហ្វ្រិកខាងត្បូង/27/Africa/Southern Africa/ZAR/Africa/Johannesburg/-25.75/28.19",
  "EG/EGY/Egypt/អេហ្ស៊ីប/20/Africa/Northern Africa/EGP/Africa/Cairo/30.04/31.24",
  "AE/ARE/United Arab Emirates/អារ៉ាប់រួម/971/Asia/Western Asia/AED/Asia/Dubai/24.47/54.37",
].map(C);
export const CONTINENTS = ["Asia", "Europe", "Africa", "Americas", "Oceania", "Antarctica"];
export const CONTINENTS_KH = ["អាស៊ី", "អឺរ៉ុប", "អាហ្វ្រិក", "អាមេរិក", "អូសេអានី", "អង់តាក់ទិក"];
export const TIME_ZONES = L(
  "Asia/Phnom_Penh,Asia/Bangkok,Asia/Ho_Chi_Minh,Asia/Singapore,Asia/Tokyo,Asia/Seoul,Asia/Shanghai,Asia/Kolkata,Asia/Dubai,Europe/London,Europe/Paris,Europe/Berlin,America/New_York,America/Chicago,America/Los_Angeles,America/Sao_Paulo,Africa/Cairo,Africa/Johannesburg,Australia/Sydney,Pacific/Auckland,UTC",
);
export const CURRENCIES = L(
  "USD|US Dollar,KHR|Cambodian Riel,EUR|Euro,GBP|Pound Sterling,JPY|Yen,CNY|Yuan Renminbi,KRW|Won,THB|Baht,VND|Dong,SGD|Singapore Dollar,AUD|Australian Dollar,CAD|Canadian Dollar,INR|Indian Rupee,MYR|Ringgit,CHF|Swiss Franc",
);

// ---- text
export const WORDS = L(
  "time,people,river,garden,market,morning,window,bridge,story,silver,forest,planet,rhythm,mountain,lantern,harbor,pencil,journey,orange,thunder,pattern,village,meadow,castle,coffee,cloud,island,signal,network,engine,future,memory,compass,summer,winter,spirit,canvas,rocket,bamboo,temple,melody,horizon,anchor,breeze,crystal,voyage,quartz,velvet,whisper,zenith",
);
export const KH_WORDS = L(
  "ស្រុក,ទឹក,ភ្លើង,ដី,ខ្យល់,ផ្កា,ដើមឈើ,សួន,ផ្សារ,ព្រឹក,ថ្ងៃ,យប់,ផ្លូវ,ស្ពាន,រឿង,ភ្នំ,ព្រៃ,ទន្លេ,សមុទ្រ,កោះ,ផ្កាយ,ព្រះច័ន្ទ,ព្រះអាទិត្យ,សៀវភៅ,សាលា,មិត្ត,គ្រួសារ,សុភមង្គល,សន្តិភាព,សេចក្តីស្រឡាញ់,ចំណេះដឹង,ការងារ,អាហារ,បាយ,ត្រី,ម្ហូប,តន្ត្រី,របាំ,វត្ត,ប្រាសាទ,ទេសចរណ៍,បច្ចេកវិទ្យា,កុំព្យូទ័រ,ទូរស័ព្ទ,អ៊ីនធឺណិត,ទិន្នន័យ,ប្រព័ន្ធ,សេវា,អតិថិជន,គម្រោង",
);
export const ZH_WORDS = L("数据,测试,系统,用户,网络,服务,文件,项目,时间,城市,朋友,学习,工作,音乐,花园,河流,山,海,书,茶");
export const JA_WORDS = L(
  "データ,テスト,システム,ユーザー,ネットワーク,サービス,ファイル,プロジェクト,時間,都市,友達,勉強,仕事,音楽,庭,川,山,海,本,お茶",
);
export const KO_WORDS = L("데이터,테스트,시스템,사용자,네트워크,서비스,파일,프로젝트,시간,도시,친구,공부,일,음악,정원,강,산,바다,책,차");
export const KH_CONNECT = L("និង,នៅ,ក្នុង,សម្រាប់,ដោយ,ពី,ទៅ,ជា,មាន,ដែល");
export const VERBS = L("builds,finds,keeps,shares,moves,opens,writes,tests,plans,draws,carries,shows,learns,helps,joins");
export const ADJ = L("quiet,bright,small,modern,simple,golden,rapid,gentle,strong,fresh,clever,steady,vivid,calm,bold");
export const SLOGANS = L(
  "Simply better,Built for tomorrow,Quality you can feel,Think bigger,Where ideas grow,Fresh every day,Made with care,Your trusted partner,Moving forward together,Small steps big results",
);
export const QUOTES = L(
  "Well begun is half done.,Simplicity is the soul of efficiency.,Measure twice and cut once.,Fortune favors the prepared mind.,Slow is smooth and smooth is fast.,Every expert was once a beginner.,Clarity beats cleverness.,Little drops of water make a mighty ocean.",
);
export const KH_QUOTES = L(
  "ចាប់ផ្តើមបានល្អ គឺបានពាក់កណ្តាលហើយ។,ភាពសាមញ្ញគឺព្រលឹងនៃប្រសិទ្ធភាព។,វាស់ពីរដង កាត់មួយដង។,អ្នកជំនាញគ្រប់រូបធ្លាប់ជាអ្នកចាប់ផ្តើមដំបូង។,ទឹកតំណក់តិចៗ ធ្វើជាមហាសាគរបាន។",
);
export const TLDS = ["com", "org", "net", "io", "dev", "co", "app"];
export const FILE_EXT = ["txt", "csv", "json", "pdf", "png", "jpg", "docx", "xlsx", "zip", "md", "xml", "log", "mp4", "mp3"];
export const FILE_DIRS = ["docs", "images", "reports", "backup", "src", "assets", "uploads", "data", "tmp", "archive"];
export const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  "curl/8.5.0",
  "PostmanRuntime/7.37.0",
];
export const HTTP_STATUS: [number, string][] = [
  [200, "OK"],
  [201, "Created"],
  [204, "No Content"],
  [301, "Moved Permanently"],
  [302, "Found"],
  [304, "Not Modified"],
  [400, "Bad Request"],
  [401, "Unauthorized"],
  [403, "Forbidden"],
  [404, "Not Found"],
  [408, "Request Timeout"],
  [409, "Conflict"],
  [422, "Unprocessable Entity"],
  [429, "Too Many Requests"],
  [500, "Internal Server Error"],
  [502, "Bad Gateway"],
  [503, "Service Unavailable"],
  [504, "Gateway Timeout"],
];
export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
export const API_PATHS = [
  "/api/v1/users",
  "/api/v1/orders",
  "/api/v1/products",
  "/api/v1/invoices",
  "/api/v1/sessions",
  "/health",
  "/api/v1/search",
  "/api/v1/reports",
  "/login",
  "/static/app.js",
];

// ---- business
export const COMPANY_A = L(
  "Angkor,Mekong,Bayon,Lotus,Sunrise,Golden,Silver,Pacific,Delta,Nova,Apex,Vertex,Orion,Zenith,Harmony,Summit,Blue River,Green Field,Red Lantern,Jade",
);
export const COMPANY_B = L(
  "Trading,Logistics,Technologies,Foods,Holdings,Consulting,Industries,Construction,Textiles,Energy,Digital,Travel,Retail,Agro,Solutions",
);
export const COMPANY_SUFFIX = L("Co., Ltd.,PLC,Inc.,Group,LLC,Corp.");
export const INDUSTRIES = L(
  "Agriculture|កសិកម្ម,Banking|ធនាគារ,Construction|សំណង់,Education|អប់រំ,Energy|ថាមពល,Healthcare|សុខាភិបាល,Hospitality|បដិសណ្ឋារកិច្ច,Information Technology|ព័ត៌មានវិទ្យា,Logistics|ភស្តុភារ,Manufacturing|ផលិតកម្ម,Retail|លក់រាយ,Telecommunications|ទូរគមនាគមន៍,Tourism|ទេសចរណ៍,Garment|កាត់ដេរ,Real Estate|អចលនទ្រព្យ",
);
export const DEPARTMENTS = L(
  "Human Resources|ធនធានមនុស្ស,Finance|ហិរញ្ញវត្ថុ,Engineering|វិស្វកម្ម,Sales|លក់,Marketing|ទីផ្សារ,Operations|ប្រតិបត្តិការ,Customer Support|គាំទ្រអតិថិជន,Legal|ច្បាប់,Procurement|លទ្ធកម្ម,IT|ព័ត៌មានវិទ្យា,Quality Assurance|ធានាគុណភាព,Administration|រដ្ឋបាល",
);
const inventoryCategories = {
  electronics: "Electronics|គ្រឿងអេឡិចត្រូនិក",
  home: "Home & Kitchen|ផ្ទះ និងផ្ទះបាយ",
  clothing: "Clothing|សម្លៀកបំពាក់",
  sports: "Sports|កីឡា",
  beauty: "Beauty|សម្រស់",
  grocery: "Grocery|គ្រឿងទេស",
  office: "Office|ការិយាល័យ",
};
export const INVENTORY_PRODUCTS = [
  { name: "Wireless Mouse|កុំព្យូទ័រកណ្តុរ", category: inventoryCategories.electronics },
  { name: "Mechanical Keyboard|ក្តារចុច", category: inventoryCategories.electronics },
  { name: "USB-C Cable|ខ្សែ USB", category: inventoryCategories.electronics },
  { name: "Laptop Stand|ជើងទ្រកុំព្យូទ័រ", category: inventoryCategories.office },
  { name: "Desk Lamp|ចង្កៀងតុ", category: inventoryCategories.home },
  { name: "Water Bottle|ដបទឹក", category: inventoryCategories.home },
  { name: "Backpack|កាបូបស្ពាយ", category: inventoryCategories.clothing },
  { name: "Running Shoes|ស្បែកជើងរត់", category: inventoryCategories.sports },
  { name: "Cotton T-Shirt|អាវយឺត", category: inventoryCategories.clothing },
  { name: "Ceramic Mug|កែវសេរ៉ាមិច", category: inventoryCategories.home },
  { name: "Notebook|សៀវភៅកត់ត្រា", category: inventoryCategories.office },
  { name: "Bluetooth Speaker|អូប៉ាល័រប៊្លូធូស", category: inventoryCategories.electronics },
  { name: "Phone Case|ស្រោមទូរស័ព្ទ", category: inventoryCategories.electronics },
  { name: "Coffee Beans|គ្រាប់កាហ្វេ", category: inventoryCategories.grocery },
  { name: "Green Tea|តែបៃតង", category: inventoryCategories.grocery },
  { name: "Rice Cooker|ឆ្នាំងបាយអគ្គិសនី", category: inventoryCategories.home },
  { name: "Yoga Mat|កម្រាលយ៉ូហ្គា", category: inventoryCategories.sports },
  { name: "Sunglasses|វ៉ែនតាការពារភ្នែក", category: inventoryCategories.clothing },
  { name: "Umbrella|ឆ័ត្រ", category: inventoryCategories.clothing },
  { name: "Power Bank|បារ៉ាស៊ីតសាកថ្ម", category: inventoryCategories.electronics },
  { name: "Monitor|អេក្រង់ម៉ូនីទ័រ", category: inventoryCategories.electronics },
  { name: "Office Chair|កៅអីការិយាល័យ", category: inventoryCategories.office },
  { name: "Wall Clock|នាឡិកាព្យួរជញ្ជាំង", category: inventoryCategories.home },
  { name: "Tote Bag|កាបូបកាន់", category: inventoryCategories.clothing },
  { name: "Face Mask|ម៉ាស់មុខ", category: inventoryCategories.beauty },
];
/* Per-category commerce facts: unit price range (USD) and brands that plausibly sell that kind of product. */
export const INVENTORY_CATEGORY_FACTS: Record<string, { price: [number, number]; brands: string[] }> = {
  [inventoryCategories.electronics]: { price: [8, 450], brands: ["Bluepeak", "Lumina", "Northwind", "Kestrel"] },
  [inventoryCategories.home]: { price: [5, 180], brands: ["Maplewood", "Elmwood", "Juniper", "Aurora"] },
  [inventoryCategories.clothing]: { price: [6, 90], brands: ["Ironbark", "Dunmore", "Fernleaf", "Cinder"] },
  [inventoryCategories.sports]: { price: [12, 120], brands: ["Kestrel", "Ironbark", "Northwind"] },
  [inventoryCategories.beauty]: { price: [3, 60], brands: ["Glowline", "Ostara", "Lumina"] },
  [inventoryCategories.grocery]: { price: [2, 35], brands: ["Harvest&Co", "Fernleaf", "Ostara"] },
  [inventoryCategories.office]: { price: [2, 300], brands: ["Elmwood", "Bluepeak", "Maplewood", "Cinder"] },
};
export const PRODUCTS = INVENTORY_PRODUCTS.map(({ name }) => name.split("|")[0]);
export const PRODUCTS_KH = INVENTORY_PRODUCTS.filter(({ name }) => name.includes("|")).map(({ name }) => name.split("|")[1]);
export const BRANDS = L(
  "Aurora,Bluepeak,Cinder,Dunmore,Elmwood,Fernleaf,Glowline,Harvest&Co,Ironbark,Juniper,Kestrel,Lumina,Maplewood,Northwind,Ostara",
);
export const PRODUCT_CATS = L(
  "Electronics|គ្រឿងអេឡិចត្រូនិក,Home & Kitchen|ផ្ទះ និងផ្ទះបាយ,Clothing|សម្លៀកបំពាក់,Sports|កីឡា,Books|សៀវភៅ,Beauty|សម្រស់,Toys|ក្មេងលេង,Grocery|គ្រឿងទេស,Office|ការិយាល័យ,Garden|សួនច្បារ",
);
export const COLORS = L("Red,Blue,Green,Black,White,Silver,Gold,Orange,Purple,Gray");
export const SIZES = ["XS", "S", "M", "L", "XL"];
export const ORDER_STATUS = L("pending,paid,processing,shipped,delivered,cancelled,refunded");
export const PAY_STATUS = L("PENDING,AUTHORIZED,CAPTURED,SETTLED,FAILED,REVERSED,REFUNDED");
export const CARRIERS = L("Sample Express,Demo Freight,Test Parcel,Mock Courier");

// ---- finance (synthetic only)
/** Published payment-provider test card numbers: they never authorize against real issuers. */
export const TEST_CARDS: [brand: string, pan: string][] = [
  ["Visa", "4242424242424242"],
  ["Visa", "4000056655665556"],
  ["Mastercard", "5555555555554444"],
  ["Mastercard", "2223003122003222"],
  ["Amex", "378282246310005"],
  ["Discover", "6011111111111117"],
  ["Diners", "3056930009020004"],
  ["JCB", "3566002020360505"],
];
export const BANK_PRODUCTS = L(
  "Savings Account,Current Account,Fixed Deposit,Personal Loan,Home Loan,SME Loan,Credit Card,Debit Card,Mobile Banking,Remittance",
);
export const BANK_BRANCHES = L("Main Branch,Central Branch,Riverside Branch,Airport Branch,Market Branch,University Branch,Harbor Branch");
export const TX_TYPES = L("deposit,withdrawal,transfer,payment,fee,interest,refund");

// ---- entertainment
export const GENRES = L(
  "Drama|ល្ខោន,Comedy|កំប្លែង,Action|សកម្មភាព,Thriller|រន្ធត់,Romance|ស្នេហា,Documentary|ឯកសារ,Animation|គំនូរជីវចល,Sci-Fi|វិទ្យាសាស្ត្រប្រឌិត,Horror|ភ័យរន្ធត់,Family|គ្រួសារ,Adventure|ដំណើរផ្សងព្រេង,Mystery|អាថ៌កំបាំង",
);
export const MOVIE_A = L("Last,Silent,Golden,Hidden,Broken,Endless,Midnight,Burning,Distant,Forgotten,Rising,Secret");
export const MOVIE_B = L("River,Garden,Harbor,Kingdom,Promise,Echo,Journey,Letter,Mirror,Shadow,Horizon,Season,Dawn,Bridge");
export const MPAA = ["G", "PG", "PG-13", "R", "NC-17"];
export const STUDIOS = L("Sample Pictures,Demo Studios,Test Film House,Mock Entertainment,Lotus Frame Films");

// ---- education
export const SUBJECTS = L(
  "Mathematics|គណិតវិទ្យា,Physics|រូបវិទ្យា,Chemistry|គីមីវិទ្យា,Biology|ជីវវិទ្យា,Khmer Literature|អក្សរសាស្ត្រខ្មែរ,English|អង់គ្លេស,History|ប្រវត្តិវិទ្យា,Geography|ភូមិវិទ្យា,Computer Science|វិទ្យាសាស្ត្រកុំព្យូទ័រ,Economics|សេដ្ឋកិច្ច,Art|សិល្បៈ,Physical Education|អប់រំកាយ",
);
export const FACULTIES = L(
  "Faculty of Science|មហាវិទ្យាល័យវិទ្យាសាស្ត្រ,Faculty of Engineering|មហាវិទ្យាល័យវិស្វកម្ម,Faculty of Business|មហាវិទ្យាល័យពាណិជ្ជកម្ម,Faculty of Arts|មហាវិទ្យាល័យសិល្បៈ,Faculty of Education|មហាវិទ្យាល័យអប់រំ,Faculty of Law|មហាវិទ្យាល័យនីតិសាស្ត្រ",
);
export const SCHOOL_KINDS = L("Primary School,Secondary School,High School,Institute,Academy");
export const UNIVERSITIES = L(
  "Lotus National University,Mekong Institute of Technology,Angkor Business University,Sample State University,Demo Polytechnic",
);
export const GRADES = ["A", "B", "C", "D", "E", "F"];
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DAYS_KH = ["ច័ន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍", "អាទិត្យ"];
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const MONTHS_KH = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];

// ---- healthcare (invented, ICD-style synthetic terms; not real codes)
export const DIAGNOSES = L(
  "SYN-A01|Synthetic mild fever,SYN-B12|Synthetic seasonal allergy,SYN-C03|Synthetic sprained wrist,SYN-D22|Synthetic mild headache,SYN-E05|Synthetic routine check-up,SYN-F14|Synthetic common cold,SYN-G09|Synthetic dental follow-up,SYN-H31|Synthetic minor skin rash,SYN-J18|Synthetic vitamin deficiency check,SYN-K27|Synthetic back strain",
);
export const SPECIALTIES = L("General Practice,Pediatrics,Cardiology,Dermatology,Orthopedics,Radiology,Dentistry,Ophthalmology");
export const HOSPITALS = L("Sample General Hospital,Demo Community Clinic,Test Regional Hospital,Mock Medical Center,Lotus Health Clinic");
export const LAB_TESTS: [string, string, number, number][] = [
  ["Synthetic Glucose", "mg/dL", 70, 99],
  ["Synthetic Hemoglobin", "g/dL", 12, 17],
  ["Synthetic Cholesterol", "mg/dL", 125, 200],
  ["Synthetic Creatinine", "mg/dL", 0.6, 1.3],
  ["Synthetic WBC", "x10^9/L", 4, 11],
  ["Synthetic Platelets", "x10^9/L", 150, 400],
];

/** Splits a "roman|native" bank entry for a locale preference. */
export const form = (entry: string, native: boolean): string => {
  const i = entry.indexOf("|");
  return i < 0 ? entry : native ? entry.slice(i + 1) : entry.slice(0, i);
};
