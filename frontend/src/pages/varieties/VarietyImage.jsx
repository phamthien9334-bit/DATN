import { useTranslation } from "react-i18next";
import { imageOf, illustrationCrop, isPhoto } from "./varietyUtils";

// Every variety shows a real cassava photo. Varieties with their own field photo use it,
// the rest get an illustrative photo that differs from its neighbours.
export default function VarietyImage({ variety, className = "" }) {
  const { t } = useTranslation();
  return (
    <img
      src={imageOf(variety)}
      alt={isPhoto(variety) ? t("var_ui.photo_alt", { name: variety.name }) : t("var_ui.illustration_alt", { name: variety.name })}
      loading="lazy"
      style={isPhoto(variety) ? undefined : illustrationCrop(variety)}
      className={`object-cover bg-gray-100 ${className}`}
    />
  );
}
