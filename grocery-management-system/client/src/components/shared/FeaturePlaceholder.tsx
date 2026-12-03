import { ShoppingBasket } from "lucide-react";
import { Link } from "react-router-dom";

type Props = {
  title: string;
  description?: string;
  eyebrow?: string;
};

export function FeaturePlaceholder({ title, description, eyebrow = "COMING SOON" }: Props) {
  return (
    <section className="feature-placeholder">
      <span className="placeholder-icon"><ShoppingBasket size={22} /></span>
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{description ?? `The ${title.toLowerCase()} workflow is not built yet.`}</p>
      <Link to="/" className="button button-secondary">Back to dashboard</Link>
    </section>
  );
}
