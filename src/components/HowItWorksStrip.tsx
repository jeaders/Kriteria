"use client";

import { motion } from "framer-motion";
import { Database, Scale, Sparkles } from "lucide-react";

const STEPS = [
  {
    num: "01",
    icon: Database,
    color: "#3B49DF",
    bg: "#EEF0FF",
    title: "Estrazione multi-fonte reale",
    desc: "Interroghiamo in tempo reale Wikidata, le schede tecniche di Wikipedia (IT/EN) e Open Food Facts per gli alimenti. Nessun dato inventato o pre-confezionato.",
  },
  {
    num: "02",
    icon: Scale,
    color: "#0D9468",
    bg: "#E7F7F1",
    title: "Matrice allineata fino a 3 oggetti",
    desc: "I parametri tecnici vengono tradotti, allineati e normalizzati con link diretto alla fonte originale. Se un dato manca, lo indichiamo onestamente come non disponibile.",
  },
  {
    num: "03",
    icon: Sparkles,
    color: "#C85A17",
    bg: "#FEF0E6",
    title: "Verdetto AI personalizzabile",
    desc: "L'AI gratuita analizza esclusivamente i fatti recuperati per spiegarti quale oggetto conviene davvero. Regola i pesi dei criteri e fai domande di approfondimento.",
  },
];

export function HowItWorksStrip() {
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 mt-20">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <p className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#78808E] mb-2">
          Trasparenza &amp; Metodo
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0E1116]">
          Ogni numero ha una{" "}
          <span className="font-serif italic font-normal text-[1.16em] text-[#3B49DF]">
            fonte verificabile
          </span>
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {STEPS.map((s, idx) => {
          const Icon = s.icon;
          return (
            <motion.div
              key={s.num}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-30px" }}
              transition={{ duration: 0.35, delay: idx * 0.08 }}
              className="kriteria-surface rounded-2xl p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ backgroundColor: s.bg, color: s.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#9AA1AE]">{s.num}</span>
                </div>
                <h3 className="text-[16px] font-bold text-[#0E1116] tracking-tight mb-2">
                  {s.title}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-[#4B525E]">{s.desc}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
