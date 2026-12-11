import { redirect } from "next/navigation";

/** "/" is only an entry point: middleware.ts sends visitors to /welcome, /join or /sage. This is the fallback. */
export default function Home() {
  redirect("/sage");
}
