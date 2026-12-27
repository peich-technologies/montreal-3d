import { notFound } from "next/navigation";
import Look from "./Look";

/** A bare page to look at the light layer with, by whoever builds it. It is not part of the site. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Look />;
}
