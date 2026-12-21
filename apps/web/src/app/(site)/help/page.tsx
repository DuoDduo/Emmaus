import type { Metadata } from "next";
import FaqPage from "../faq/page";

/** /help shows the same questions and answers as /faq. */
export const metadata: Metadata = { title: "Help" };

export default FaqPage;
