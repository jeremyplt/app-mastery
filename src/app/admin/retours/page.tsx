import type { Metadata } from "next";
import Retours from "./Retours";

export const metadata: Metadata = { title: "Retours et annonces" };

// Ce que les élèves demandent depuis leur espace, les formats à décider et les
// annonces que tout le monde voit.
export default function RetoursPage() {
  return <Retours />;
}
