/**
 * Decorative study shapes (stack of books, open book, bookmark, pencil).
 * They sit behind the app content, ignore pointer events and use very low
 * contrast so they never compete with text or buttons.
 */
export default function BookDecor() {
  return (
    <div className="book-decor" aria-hidden="true">
      <svg className="book-decor-item book-decor-books" viewBox="0 0 210 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="14" y="104" width="168" height="24" rx="9" stroke="currentColor" strokeWidth="3" />
        <path d="M48 104v24M140 104v24" stroke="currentColor" strokeWidth="3" />
        <rect x="30" y="74" width="142" height="24" rx="9" stroke="currentColor" strokeWidth="3" />
        <path d="M64 74v24M150 74v24" stroke="currentColor" strokeWidth="3" />
        <rect x="48" y="44" width="112" height="24" rx="9" stroke="currentColor" strokeWidth="3" transform="rotate(-4 48 44)" />
        <path d="M100 42l-8 6 12 2z" fill="currentColor" />
        <path d="M170 46l18-12 6 4-18 12z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      </svg>

      <svg className="book-decor-item book-decor-open" viewBox="0 0 240 170" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M120 34C96 16 62 10 28 16v112c34-6 68 0 92 18V34Z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M120 34c24-18 58-24 92-18v112c-34-6-68 0-92 18V34Z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M120 34v112" stroke="currentColor" strokeWidth="3" />
        <path d="M48 50c18-3 34 0 50 8M48 72c18-3 34 0 50 8M48 94c18-3 34 0 50 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M192 50c-18-3-34 0-50 8M192 72c-18-3-34 0-50 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>

      <svg className="book-decor-item book-decor-bookmark" viewBox="0 0 70 130" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 8h42v110l-21-18-21 18V8Z" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M24 34h22" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      </svg>

      <svg className="book-decor-item book-decor-pencil" viewBox="0 0 260 90" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M34 22h176v34H34z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M210 22l30 17-30 17V22Z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M226 34l14 5-14 5v-10Z" fill="currentColor" />
        <path d="M34 22L10 39l24 17V22Z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M74 22v34M170 22v34" stroke="currentColor" strokeWidth="3" />
      </svg>
    </div>
  );
}
