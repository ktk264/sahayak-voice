import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Volume2,
  Share2,
  Copy,
  Check,
  ExternalLink,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { Translations } from "../i18n";
import { SchemeItem } from "../types";

interface SchemeCardProps {
  scheme: SchemeItem;
  checkedDocs: Record<string, boolean>;
  onToggleDoc: (schemeId: number, docLabel: string) => void;
  onReadAloud: (text: string) => void;
  t: Translations;
}

export const SchemeCard: React.FC<SchemeCardProps> = ({
  scheme,
  checkedDocs,
  onToggleDoc,
  onReadAloud,
  t,
}) => {
  const [docsExpanded, setDocsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const isCentral = scheme.level.toLowerCase() === "central" || scheme.state === "All India";
  const badgeText = isCentral
    ? t.centralBadge
    : scheme.state
    ? `${scheme.state}`
    : t.stateBadge;

  const docs = scheme.document_checklist || [];
  const checkedCount = docs.filter((d) => checkedDocs[d]).length;

  const buildShareText = () => {
    const docLines =
      docs.length > 0
        ? docs.map((d) => `- ${d}`).join("\n")
        : `- ${t.noDocsListed}`;
    return [
      `*${scheme.title}* (${badgeText})`,
      "",
      scheme.summary,
      "",
      `${t.benefitsLabel}: ${scheme.benefits}`,
      "",
      `${t.documentsNeeded}:`,
      docLines,
      scheme.official_url ? `\n${t.officialPortal}: ${scheme.official_url}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleReadCard = () => {
    const narration = `${scheme.title}. ${scheme.summary}. ${t.benefitsLabel}: ${scheme.benefits}`;
    onReadAloud(narration);
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(buildShareText())}`;

  return (
    <article className="bg-white rounded-2xl shadow-sm border border-stone-200 p-4 sm:p-5 space-y-3.5">
      {/* Top Badge + Category */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-bold border ${
            isCentral
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-sky-50 border-sky-300 text-[#0F2942]"
          }`}
        >
          {badgeText}
        </span>

        {scheme.scheme_category && (
          <span className="text-xs font-semibold text-slate-600 bg-stone-100 px-2.5 py-1 rounded-full">
            {scheme.scheme_category}
          </span>
        )}
      </div>

      {/* Scheme Title & Summary */}
      <div>
        <h3 className="text-xl font-extrabold text-[#0F2942] leading-snug">
          {scheme.title}
        </h3>
        {scheme.summary && (
          <p className="mt-2 text-base text-slate-700 leading-relaxed">
            {scheme.summary}
          </p>
        )}
      </div>

      {/* Eligibility Reason */}
      {scheme.eligibility_reason && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-base text-emerald-950">
            <span className="font-bold">{t.whyEligible}: </span>
            <span>{scheme.eligibility_reason}</span>
          </div>
        </div>
      )}

      {/* Benefits */}
      {scheme.benefits && (
        <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-3 text-base text-[#0F2942]">
          <span className="font-bold">{t.benefitsLabel}: </span>
          <span>{scheme.benefits}</span>
        </div>
      )}

      {/* Expandable Document Checklist */}
      <div className="border border-stone-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setDocsExpanded((prev) => !prev)}
          aria-expanded={docsExpanded}
          className="w-full min-h-[48px] px-4 py-3 bg-stone-50 hover:bg-stone-100 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <span className="flex items-center gap-2 text-base font-bold text-[#0F2942]">
            <FileText className="w-5 h-5 text-[#D97706] shrink-0" />
            <span>{t.documentsNeeded}</span>
            {docs.length > 0 && (
              <span className="text-sm font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                {checkedCount}/{docs.length} {t.docsCheckedCount}
              </span>
            )}
          </span>
          {docsExpanded ? (
            <ChevronUp className="w-5 h-5 text-slate-600 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-600 shrink-0" />
          )}
        </button>

        {docsExpanded && (
          <div className="p-3 bg-white border-t border-stone-200 space-y-2">
            {docs.length === 0 ? (
              <p className="text-base text-slate-600">{t.noDocsListed}</p>
            ) : (
              docs.map((doc) => {
                const isChecked = Boolean(checkedDocs[doc]);
                return (
                  <label
                    key={doc}
                    className={`min-h-[44px] p-2.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                      isChecked
                        ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                        : "bg-[#FAF9F6] border-stone-200 text-[#0F2942] hover:bg-stone-100"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleDoc(scheme.id, doc)}
                      className="mt-0.5 w-6 h-6 rounded border-slate-400 text-emerald-700 focus:ring-amber-500 shrink-0"
                    />
                    <span
                      className={`text-base leading-snug ${
                        isChecked ? "line-through opacity-80" : "font-medium"
                      }`}
                    >
                      {doc}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Action Buttons: Read Aloud, WhatsApp, Copy, Official Portal */}
      <div className="pt-1 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleReadCard}
          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#1A3B5C] text-white text-base font-bold flex items-center gap-2 transition-colors"
        >
          <Volume2 className="w-5 h-5" />
          <span>{t.readAloud}</span>
        </button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-base font-bold flex items-center gap-2 transition-colors"
        >
          <Share2 className="w-5 h-5" />
          <span>{t.shareWhatsapp}</span>
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#0F2942] text-base font-bold flex items-center gap-2 border border-stone-300 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-5 h-5 text-emerald-700" />
              <span className="text-emerald-800">{t.copiedText}</span>
            </>
          ) : (
            <>
              <Copy className="w-5 h-5" />
              <span>{t.copyText}</span>
            </>
          )}
        </button>

        {scheme.official_url && (
          <a
            href={scheme.official_url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-base font-bold flex items-center gap-2 transition-colors"
          >
            <span>{t.officialPortal}</span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
        )}
      </div>
    </article>
  );
};
