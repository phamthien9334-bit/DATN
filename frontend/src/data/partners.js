import agiLogo from "../assets/partners/agi.png";
import fatLogo from "../assets/partners/fat-uet.png";
import vinbigdataLogo from "../assets/partners/vinbigdata.png";

// Partner institutions shown on the home page and in the footer.
// `nameKey` points to the translated full name under "partners" in locales.
export const partners = [
  {
    id: "agi",
    nameKey: "partners.agi",
    logo: agiLogo,
    url: "https://agi.gov.vn",
  },
  {
    id: "fat",
    nameKey: "partners.fat",
    logo: fatLogo,
    url: "https://www.facebook.com/UET.FAT",
  },
  {
    id: "vinbigdata",
    nameKey: "partners.vinbigdata",
    logo: vinbigdataLogo,
    url: "https://www.facebook.com/VinUniBigdata",
  },
];
