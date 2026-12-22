import { Link } from 'react-router-dom'

const stages = [
  ['Account created', 'Completed', '✓'],
  ['Admin review', 'In progress', '02'],
  ['Access granted', 'Pending', '03'],
]

export default function AwaitingApproval({ username }) {
  return <section className="approval-screen relative isolate mx-auto max-w-5xl overflow-hidden rounded-[28px] border border-white/10 bg-[#090e12] text-[#edf5f4]" aria-labelledby="approval-heading">
    <div className="approval-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-9">
      <span className="font-display font-bold tracking-widest">OPS KE <span className="ml-2 font-mono text-[10px] font-normal tracking-[.2em] text-[#a0b4b9]">/ MEMBER ACCESS</span></span>
      <span role="status" className="inline-flex items-center gap-2 font-mono text-xs text-[#ffca74]"><span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" /> Pending approval</span>
    </div>
    <div className="approval-enter grid items-center gap-5 px-5 py-8 sm:px-9 md:grid-cols-[1fr_220px] md:gap-9 md:py-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-[.22em] text-[#ffca74]">Registration · Stage 02 / 03</p>
        <h1 id="approval-heading" className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">Awaiting Approval</h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#b4c5c9] sm:text-base">Your account is in the queue. The OPS KE administration team is reviewing your registration. Once approved, you can sign in and access the member area.</p>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-l-2 border-[#ffbe50]/60 pl-4 text-sm">
          <div><dt className="text-xs text-[#a0b4b9]">Registered username</dt><dd className="mt-1 font-semibold">{username}</dd></div>
          <div><dt className="text-xs text-[#a0b4b9]">Account status</dt><dd className="mt-1 font-semibold text-[#ffca74]">In review</dd></div>
        </dl>
      </div>
      <div className="approval-signal relative mx-auto grid aspect-square w-32 place-items-center rounded-full border border-dashed border-[#ffbe50]/35 md:w-44" aria-hidden="true">
        <div className="approval-orbit absolute inset-2 rounded-full border border-white/15 border-t-[#ffbe50]" />
        <div className="approval-pulse absolute inset-6 rounded-full border border-[#ffbe50]/40" />
        <svg width="34" height="38" viewBox="0 0 34 38" fill="none" className="text-[#ffca74]"><path stroke="currentColor" strokeWidth="1.5" d="M17 2 30 7v9c0 8-5 14-13 19C9 30 4 24 4 16V7L17 2Z"/><path stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M17 11v8l5 3"/></svg>
      </div>
    </div>
    <ol aria-label="Registration progress" className="approval-enter grid divide-y divide-white/10 border-y border-white/10 bg-black/20 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {stages.map(([title, state, marker], index) => <li key={title} aria-current={index === 1 ? 'step' : undefined} className={`flex items-center gap-3 px-5 py-4 sm:px-6 ${index === 1 ? 'bg-[#ffbe50]/10' : ''}`}>
        <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border font-mono text-xs ${index === 0 ? 'border-emerald-300/25 text-emerald-300' : index === 1 ? 'border-[#ffbe50]/50 text-[#ffca74]' : 'border-white/15 text-[#a0b4b9]'}`}>{marker}</span>
        <div><p className="text-sm font-semibold">{title}</p><p className="text-xs text-[#a0b4b9]">{state}</p></div>
      </li>)}
    </ol>
    <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-9">
      <p className="max-w-md text-xs leading-relaxed text-[#a0b4b9]">Have a question? Reply to the clan admin who sent your private invitation.</p>
      <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm font-semibold"><a className="text-[#ffca74] hover:underline" href="https://www.tiktok.com/@opskegamer" target="_blank" rel="noopener noreferrer">OPS KE on TikTok ↗</a><Link className="hover:underline" to="/">Back to home</Link></div>
    </div>
  </section>
}
