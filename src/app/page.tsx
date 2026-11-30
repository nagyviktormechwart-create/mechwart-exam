import { redirect } from "next/navigation";

export default function Home() {
  redirect("/join"); // a diákok innen indulnak; a tanári belépés a /login oldalon van
}
