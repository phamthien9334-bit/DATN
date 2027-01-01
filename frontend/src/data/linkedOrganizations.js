import mostLogo from "../assets/organizations/most.png";
import emblem from "../assets/organizations/national-emblem.png";
import extensionLogo from "../assets/organizations/khuyen-nong.png";
import vaasLogo from "../assets/organizations/vaas.png";
import vnuaLogo from "../assets/organizations/vnua.png";

// Reference organisations listed on the home page. Unlike `partners`, they do not
// support Cassava Hub. Names and roles live under "linked_orgs" in locales.
// No separate mark was found for the agriculture ministry, so it uses the
// national emblem shown on its portal.
export const linkedOrganizations = [
  { id: "most", logo: mostLogo, url: "https://mst.gov.vn/" },
  { id: "mae", logo: emblem, url: "https://mae.gov.vn/" },
  { id: "naec", logo: extensionLogo, url: "https://khuyennongvn.gov.vn/" },
  { id: "vaas", logo: vaasLogo, url: "https://vaas.vn/" },
  { id: "vnua", logo: vnuaLogo, url: "https://vnua.edu.vn/" },
];
