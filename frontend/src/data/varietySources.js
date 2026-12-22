// Evidence for the variety library, taken from the documents in /tai-lieu.
// SOURCE_DOCS are Drive file ids of single papers; VARIETY_EVIDENCE is keyed
// by the variety id shared by cassavaVarieties.js and cassavaVarieties_en.js.
// Trial figures are copied from the tables of each paper: yield is fresh root
// yield in t/ha, starch and dm are root starch and dry matter content in %.

const ws = (n, year) => ({
  vi: `Hội thảo sắn châu Á lần ${n}, ${year}`,
  en: `${n}th Asian Cassava Workshop, ${year}`,
});

export const SOURCE_DOCS = {
  vn2000: {
    id: "1sBFjKfxKWtuR0KjLV0ErHYk2oS6uSELp",
    title: "Cassava Breeding and Varietal Dissemination in Vietnam from 1975 to 2000",
    authors: "Hoang Kim, Pham Van Bien, Tran Ngoc Quyen, Tran Ngoc Ngoan, Trinh Phuong Loan, K. Kawano",
    in: ws(6, 2000),
  },
  vn2002: {
    id: "1LPXkjvQZ5chR8pSjLvrXe4o0R6RYLONB",
    title: "Genetic Improvement of Cassava in Vietnam: Current Status and Future Approaches",
    authors: "Hoang Kim, Tran Ngoc Ngoan, Trinh Thi Phuong Loan, H. Ceballos",
    in: ws(7, 2002),
  },
  vn2008: {
    id: "1YGo4fwmBnKhjaiBBz6cNqGlZ5pGzJ6tE",
    title: "Recent Progress in Cassava Breeding and the Selection of Improved Cultivars in Vietnam",
    authors: "Hoang Kim, Nguyen Phuong, Hoang Long, Tran Cong Khanh, H. Ceballos, R. Howeler",
    in: ws(8, 2008),
  },
  th2000: {
    id: "1Xt0Cqgpd9JbV9AJJQOW7Al-ome0Ke1oe",
    title: "Cassava Breeding and Varietal Dissemination in Thailand: Major Achievements during the Past 25 Years",
    authors: "Supachai Sarakarn, Atchara Limsila, Watana Watananonta, Danai Suparhan, Preecha Suriyapan",
    in: ws(6, 2000),
  },
  th2002: {
    id: "1MZThQ0R33bC2q94IcZZUPajJhOHjXWXc",
    title: "Breeding and Dissemination of New Cassava Varieties in Thailand",
    authors: "C. Rojanaridpiched, V. Vichukit, E. Sarobol, P. Changlek",
    in: ws(7, 2002),
  },
  th2008: {
    id: "1NZSCG7IFVnUcF94RMAwkpmWMIDKnmrxd",
    title: "Cassava in Asia: A Potential New Green Revolution in the Making",
    authors: "Reinhardt H. Howeler",
    in: ws(8, 2008),
  },
  lao: {
    id: "1lppCf4hASwo9SdBIkjLwCIMXGRW2YbRD",
    title: "Improved Cassava Varieties for Smallholder Farmers in Lao PDR",
    authors: "NAFRI, CIAT",
    in: { vi: "Tờ thông tin kỹ thuật sắn tại Lào, 2012", en: "Cassava fact sheets for Laos, 2012" },
  },
  kh: {
    id: "1qEGA6WjBTM_3Ga6BCbt5wE1_lGSvQNp5",
    title: "Improved Cassava Varieties for Smallholder Farmers in Cambodia",
    authors: "CARDI, CIAT",
    in: { vi: "Tờ thông tin kỹ thuật sắn tại Campuchia, 2012", en: "Cassava fact sheets for Cambodia, 2012" },
  },
  in2000: {
    id: "1xvKagHg_jwQYQveMJ_s7XFw3zQ9UKZAV",
    title: "Cassava Breeding and Varietal Dissemination in India: Major Achievements during the Past 25-30 Years",
    authors: "K. Abraham, S.G. Nair, S.K. Naskar",
    in: ws(6, 2000),
  },
  id2000: {
    id: "1Gjp6_y2iG4cb3RCgsJH_1mMpgusV4DEO",
    title: "Cassava Breeding and Varietal Dissemination in Indonesia during 1975-2000",
    authors: "Koes Hartojo, Soemarjo Poespodarsono, Palupi Puspitorini",
    in: ws(6, 2000),
  },
  id2008: {
    id: "1zadd0qqQVcI0_1a4OklqKcbpXDl7XSiE",
    title: "Recent Progress in Cassava Breeding in Indonesia",
    authors: "Sholihin",
    in: ws(8, 2008),
  },
  ph2000: {
    id: "1SkxByms-8Xp1O0pFbKP0MYfL6YC1b21u",
    title: "Cassava Breeding and Varietal Dissemination in the Philippines: Major Achievements during the Past 20 Years",
    authors: "Algerico M. Mariscal, Reynaldo V. Bergantin, Anita D. Troyo",
    in: ws(6, 2000),
  },
  my2000: {
    id: "1LhkDgDXJiQAtzUNDe0OE8LcZZyJH0l1G",
    title: "Cassava Breeding and Agronomy Research in Malaysia during the Past 15 Years",
    authors: "Tan Swee Lian",
    in: ws(6, 2000),
  },
  diseases: {
    id: "1gPC3RihtUNVIsDEvJ8F3o029X6GtNJEz",
    title: "Cassava Diseases in Latin America, Africa and Asia",
    authors: "Elizabeth Alvarez, Germán Alberto Llano, Juan Fernando Mejía",
    in: { vi: "Sổ tay cây sắn, CIAT 2012", en: "Cassava Handbook, CIAT 2012" },
  },
};

const place = (vi, en) => ({ vi, en });

const SE_RYT = place("Khảo nghiệm vùng, Nam Trung Bộ và Nam Bộ", "Regional trials, central and southern Vietnam");
const HUNG_LOC_SYT = place("Khảo nghiệm so sánh, Trung tâm Hưng Lộc, Đồng Nai", "Standard yield trial, Hung Loc Centre, Dong Nai");
const SE_2001 = place("7 khảo nghiệm, Đông Nam Bộ, thu ở 10 tháng", "7 trials, south-eastern Vietnam, harvested at 10 months");
const TAY_HOA = place("Khảo nghiệm so sánh, Tây Hòa, Trảng Bom, Đồng Nai", "Standard yield trial, Tay Hoa, Trang Bom, Dong Nai");
const TAY_NINH = place("Trung bình 3 khảo nghiệm vùng, Tây Ninh", "Mean of 3 regional trials, Tay Ninh");
const NINH_THUAN = place("Khảo nghiệm vùng, Ninh Sơn, Ninh Thuận", "Regional trial, Ninh Son, Ninh Thuan");
const YEN_BAI = place("Trung bình 3 khảo nghiệm vùng, Yên Bái", "Mean of 3 regional trials, Yen Bai");
const THAI_NGUYEN = place("Khảo nghiệm so sánh, Thái Nguyên, trung bình 3 năm", "Standard yield trials, Thai Nguyen, 3-year mean");
const HA_TAY = place("Khảo nghiệm so sánh, Thạch Thất, Hà Tây", "Standard yield trial, Thach That, Ha Tay");
const TH_30 = place("Trung bình 30 khảo nghiệm, Thái Lan", "Mean of 30 trials, Thailand");
const TH_NE = place("Trung bình 48 khảo nghiệm, Đông Bắc Thái Lan", "Mean of 48 trials, north-eastern Thailand");
const LAO_NAFRI = place("Khảo nghiệm giống, Trung tâm NAFRI, Viêng Chăn, Lào", "Variety trial, NAFRI centre, Vientiane, Laos");
const LAO_XK = place("Khảo nghiệm cùng nông dân, Xiêng Khoảng, Lào", "Farmer participatory trial, Xieng Khouang, Laos");
const KH_KC = place("Khảo nghiệm giống, Kampong Cham, Campuchia, trung bình 2 vụ", "Variety trial, Kampong Cham, Cambodia, mean of 2 seasons");
const KH_FPR = place("Khảo nghiệm cùng nông dân, Tboung Khmum, Campuchia", "Farmer participatory trial, Tboung Khmum, Cambodia");

export const VARIETY_EVIDENCE = {
  // KM 94
  1: {
    sources: ["vn2000", "vn2002", "vn2008", "th2002", "kh"],
    trials: [
      { src: "vn2000", place: SE_RYT, years: "1997-1998", n: 18, yield: 39.6, starch: 28.9, dm: 40.2 },
      { src: "vn2000", place: HUNG_LOC_SYT, years: "1998-1999", yield: 43.5, starch: 28.2, dm: 40.0 },
      { src: "vn2000", place: THAI_NGUYEN, years: "1996-1998", yield: 28.3 },
      { src: "vn2000", place: HA_TAY, years: "1998", yield: 20.6, starch: 24.1, dm: 42.3 },
      { src: "vn2002", place: SE_RYT, years: "1999-2001", n: 35, yield: 33.0, starch: 28.7, dm: 40.2 },
      { src: "vn2008", place: TAY_HOA, years: "2009", yield: 34.1, starch: 27.9, dm: 38.8 },
      { src: "vn2008", place: TAY_NINH, years: "2008-2009", yield: 33.6, starch: 28.7, dm: 39.6 },
      { src: "vn2008", place: NINH_THUAN, years: "2009", yield: 32.7, starch: 32.8 },
      { src: "vn2008", place: YEN_BAI, years: "2009", yield: 29.5, starch: 29.7, dm: 40.6 },
    ],
  },
  // KM 140
  2: {
    sources: ["vn2002", "vn2008", "lao"],
    trials: [
      { src: "vn2002", place: SE_2001, years: "2001", yield: 36.0, starch: 25.6 },
      { src: "vn2008", place: TAY_HOA, years: "2009", yield: 42.5, starch: 27.3, dm: 38.5 },
      { src: "vn2008", place: TAY_NINH, years: "2008-2009", yield: 36.2, starch: 27.5, dm: 38.5 },
      { src: "vn2008", place: NINH_THUAN, years: "2009", yield: 37.5, starch: 30.4 },
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 30.6, starch: 24.2 },
    ],
  },
  // KM 419
  3: {
    sources: ["vn2008"],
    trials: [
      { src: "vn2008", place: TAY_HOA, years: "2009", yield: 37.7, starch: 28.9, dm: 39.4 },
    ],
  },
  // Rayong 9
  5: {
    sources: ["th2008", "lao", "kh"],
    trials: [
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 26.9, starch: 24.8 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 35, starch: 31.4 },
    ],
  },
  // KU 50
  6: {
    sources: ["th2000", "th2002", "id2008", "lao", "kh"],
    trials: [
      { src: "th2002", place: TH_30, years: "1998-2000", yield: 33.6, starch: 25.0 },
      { src: "th2000", place: TH_NE, years: "1993-1998", yield: 28.4 },
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 29.7, starch: 21.4 },
      { src: "lao", place: LAO_XK, years: "2010-2011", yield: 31, starch: 30.0 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 55, starch: 27.8 },
      { src: "kh", place: KH_FPR, years: "2011-2012", yield: 45, starch: 24.5 },
    ],
  },
  // HL 23
  11: {
    sources: ["vn2000", "vn2008", "lao"],
    trials: [
      { src: "vn2000", place: SE_RYT, years: "1997-1998", n: 18, yield: 23.7, starch: 25.4, dm: 36.3 },
      { src: "vn2000", place: HUNG_LOC_SYT, years: "1998-1999", yield: 25.4, starch: 27.5, dm: 37.8 },
      { src: "vn2008", place: TAY_HOA, years: "2009", yield: 22.3, starch: 27.5, dm: 37.4 },
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 26.7, starch: 12.3 },
    ],
  },
  // HL 20
  12: { sources: ["vn2000"], trials: [] },
  // KM 98-1
  13: {
    sources: ["vn2000", "vn2002", "vn2008", "lao", "kh"],
    trials: [
      { src: "vn2000", place: SE_RYT, years: "1997-1998", n: 15, yield: 38.4, starch: 27.8, dm: 38.8 },
      { src: "vn2000", place: HUNG_LOC_SYT, years: "1998-1999", yield: 43.1, starch: 27.8, dm: 38.1 },
      { src: "vn2002", place: SE_RYT, years: "1999-2001", n: 30, yield: 32.2, starch: 27.6, dm: 38.8 },
      { src: "vn2008", place: TAY_NINH, years: "2008-2009", yield: 39.2, starch: 26.8, dm: 37.0 },
      { src: "vn2008", place: YEN_BAI, years: "2009", yield: 28.8, starch: 28.6, dm: 39.2 },
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 32.0, starch: 19.0 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 36, starch: 31.7 },
    ],
  },
  // KM 98-5
  14: {
    sources: ["vn2000", "vn2002", "vn2008"],
    trials: [
      { src: "vn2000", place: HUNG_LOC_SYT, years: "1998-1999", yield: 46.0, starch: 28.3, dm: 38.8 },
      { src: "vn2002", place: SE_RYT, years: "1999-2001", n: 31, yield: 34.5, starch: 28.5, dm: 40.5 },
      { src: "vn2008", place: TAY_HOA, years: "2009", yield: 36.5, starch: 28.5, dm: 39.4 },
      { src: "vn2008", place: TAY_NINH, years: "2008-2009", yield: 42.8, starch: 27.2, dm: 37.9 },
    ],
  },
  // Rayong 72
  15: {
    sources: ["th2000", "th2002", "lao", "kh"],
    trials: [
      { src: "th2002", place: TH_30, years: "1998-2000", yield: 37.2, starch: 23.5 },
      { src: "th2000", place: TH_NE, years: "1993-1998", yield: 34.7 },
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 39.2, starch: 19.3 },
      { src: "lao", place: LAO_XK, years: "2010-2011", yield: 38, starch: 29.0 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 30, starch: 31.4 },
    ],
  },
  // Huay Bong 60
  16: {
    sources: ["kh", "diseases"],
    trials: [
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 54, starch: 29.2 },
      { src: "kh", place: KH_FPR, years: "2011-2012", yield: 31, starch: 31.7 },
    ],
  },
  // Xanh Vinh Phu
  18: {
    sources: ["vn2000", "vn2008"],
    trials: [
      { src: "vn2000", place: THAI_NGUYEN, years: "1996-1998", yield: 19.8 },
      { src: "vn2000", place: HA_TAY, years: "1998", yield: 18.9, starch: 20.4, dm: 37.1 },
    ],
  },
  // KM 60
  30: {
    sources: ["vn2000", "vn2002", "th2000"],
    trials: [
      { src: "vn2000", place: SE_RYT, years: "1997-1998", n: 14, yield: 30.2, starch: 27.4, dm: 38.7 },
      { src: "vn2000", place: HUNG_LOC_SYT, years: "1998-1999", yield: 38.0, starch: 29.6, dm: 38.2 },
      { src: "vn2000", place: THAI_NGUYEN, years: "1996-1998", yield: 26.3 },
      { src: "vn2002", place: SE_RYT, years: "1999-2001", n: 19, yield: 24.5, starch: 27.4, dm: 38.7 },
    ],
  },
  // MCol 22
  36: { sources: ["th2000", "th2002"], trials: [] },
  // Sree Visakham, Sree Sahya, Sree Prakash
  38: { sources: ["in2000"], trials: [] },
  39: { sources: ["in2000"], trials: [] },
  40: { sources: ["in2000"], trials: [] },
  // Adira 1, Adira 4
  42: { sources: ["id2000", "id2008"], trials: [] },
  43: { sources: ["id2000", "id2008"], trials: [] },
  // Lakan, Golden Yellow
  44: { sources: ["ph2000"], trials: [] },
  45: { sources: ["ph2000"], trials: [] },
  // Black Twig
  47: { sources: ["my2000"], trials: [] },
  // KM 98-7
  51: {
    sources: ["vn2000", "vn2008"],
    trials: [
      { src: "vn2000", place: THAI_NGUYEN, years: "1996-1998", yield: 27.5 },
      { src: "vn2008", place: YEN_BAI, years: "2009", yield: 31.1, starch: 28.4, dm: 39.6 },
    ],
  },
  // SM 937-26
  52: {
    sources: ["vn2000", "vn2008"],
    trials: [
      { src: "vn2008", place: TAY_HOA, years: "2009", yield: 31.9, starch: 29.2, dm: 39.8 },
    ],
  },
  // KM 21-12
  53: {
    sources: ["vn2008"],
    trials: [
      { src: "vn2008", place: YEN_BAI, years: "2009", yield: 36.6, starch: 29.7, dm: 39.8 },
    ],
  },
  // Rayong 1
  54: {
    sources: ["th2000", "th2002", "kh"],
    trials: [
      { src: "th2000", place: TH_NE, years: "1993-1998", yield: 25.9 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 40, starch: 25.2 },
      { src: "kh", place: KH_FPR, years: "2011-2012", yield: 40, starch: 18.2 },
    ],
  },
  // Rayong 60
  55: {
    sources: ["th2000", "th2002", "vn2000", "lao", "kh"],
    trials: [
      { src: "lao", place: LAO_NAFRI, years: "2010-2011", yield: 26.4, starch: 17.8 },
      { src: "lao", place: LAO_XK, years: "2010-2011", yield: 35, starch: 26.3 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 35, starch: 28.2 },
      { src: "kh", place: KH_FPR, years: "2011-2012", yield: 43, starch: 20.3 },
    ],
  },
  // Rayong 90
  56: {
    sources: ["th2000", "th2002", "kh"],
    trials: [
      { src: "th2000", place: TH_NE, years: "1993-1998", yield: 23.9 },
      { src: "kh", place: KH_KC, years: "2010-2012", yield: 37, starch: 31.4 },
    ],
  },
};

export const evidenceOf = (variety) => VARIETY_EVIDENCE[variety.id];
