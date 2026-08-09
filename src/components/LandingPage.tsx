import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Github, GraduationCap, KeyRound, LockKeyhole, Mail, PlayCircle, QrCode, ShieldCheck, Users } from 'lucide-react';
import { GITHUB_PROJECT_URL, LICENSE_CONTACT_EMAIL } from '../lib/licensing';

type LandingPageProps = {
  onStudentAccess: () => void;
  onStaffAccess: () => void;
};

export const LandingPage: React.FC<LandingPageProps> = ({ onStudentAccess, onStaffAccess }) => (
  <div className="overflow-hidden">
    <section className="relative border-b border-slate-200 bg-[#f7f5ef]">
      <div className="absolute inset-0 academic-grid opacity-50" />
      <div className="relative mx-auto grid min-h-[680px] max-w-7xl items-center gap-14 px-6 py-20 lg:grid-cols-[1.08fr_.92fr] lg:px-10 lg:py-28">
        <div className="max-w-3xl">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-[#c6a968]/40 bg-white/80 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-[#17345c] shadow-sm">
            <GraduationCap size={16} className="text-[#a77c22]" /> EzAttendance Cloud · Live public trial
          </div>
          <h1 className="font-serif text-5xl font-semibold leading-[1.04] tracking-[-0.035em] text-[#102a4c] sm:text-6xl lg:text-7xl">
            A clearer standard for class attendance.
          </h1>
          <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-600 sm:text-xl">
            EzAttendance gives students a simple verified check-in and gives educators the reliable, course-level oversight expected in a modern academic institution.
          </p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <button onClick={onStudentAccess} className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-xl bg-[#17345c] px-7 text-sm font-bold text-white shadow-xl shadow-slate-900/10 transition hover:bg-[#102a4c]">
              Open Cloud Access <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </button>
            <button onClick={onStaffAccess} className="inline-flex min-h-14 items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-7 text-sm font-bold text-[#17345c] shadow-sm transition hover:border-[#17345c]">
              <LockKeyhole size={17} /> Educator & superuser login
            </button>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-7 gap-y-3 text-sm text-slate-600">
            {['Course-scoped educator access', 'Live attendance records', 'Persistent cloud database'].map(item => (
              <span key={item} className="flex items-center gap-2"><CheckCircle2 size={16} className="text-emerald-700" /> {item}</span>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-xl">
          <div className="absolute -inset-6 rounded-[2rem] bg-[#c6a968]/10 blur-2xl" />
          <div className="relative overflow-hidden rounded-[1.75rem] border border-white/70 bg-white p-3 shadow-2xl shadow-slate-900/15">
            <div className="rounded-[1.35rem] bg-[#102a4c] p-7 text-white sm:p-9">
              <div className="flex items-start justify-between border-b border-white/15 pb-7">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d5be83]">Current session</p>
                  <h2 className="mt-3 text-2xl font-semibold">Verified class access</h2>
                  <p className="mt-2 text-sm text-slate-300">Secure attendance from scan to record.</p>
                </div>
                <div className="rounded-xl bg-white p-3 text-[#102a4c]"><QrCode size={36} /></div>
              </div>
              <div className="grid gap-3 py-7 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4"><Clock3 size={19} className="text-[#d5be83]" /><p className="mt-5 text-xs text-slate-400">Session validation</p><p className="mt-1 font-semibold">Schedule-aware</p></div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4"><ShieldCheck size={19} className="text-[#d5be83]" /><p className="mt-5 text-xs text-slate-400">Record integrity</p><p className="mt-1 font-semibold">Verified & auditable</p></div>
              </div>
              <div className="rounded-xl bg-white p-5 text-[#102a4c]">
                <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Academic operations</p><p className="mt-1 font-semibold">One view for every role</p></div><Users size={24} /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="bg-white py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a77c22]">Purpose-built workflow</p><h2 className="mt-4 font-serif text-4xl font-semibold tracking-tight text-[#102a4c]">Professional oversight without unnecessary complexity.</h2></div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            [BookOpen, 'For students', 'A focused clock-in flow with live session validation, identity details, signature, and immediate confirmation.'],
            [GraduationCap, 'For educators', 'Course-scoped schedules, attendance records, live class status, exports, and record management.'],
            [ShieldCheck, 'For superusers', 'Institution-wide visibility with educator accounts, course assignments, access status, and complete oversight.']
          ].map(([Icon, title, copy]: any) => <article key={title} className="rounded-2xl border border-slate-200 bg-[#fbfaf7] p-7 transition hover:-translate-y-1 hover:shadow-lg"><div className="inline-flex rounded-xl bg-[#17345c] p-3 text-white"><Icon size={22} /></div><h3 className="mt-6 text-lg font-bold text-[#102a4c]">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{copy}</p></article>)}
        </div>
      </div>
    </section>

    <section className="border-y border-slate-200 bg-[#f7f5ef] py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a77c22]">Product walkthrough</p><h2 className="mt-4 font-serif text-4xl font-semibold text-[#102a4c]">See the complete academic workflow.</h2><p className="mt-4 leading-7 text-slate-600">Follow the student check-in, educator course management, and superuser oversight experience before deploying your own 90-day evaluation.</p></div><a href={GITHUB_PROJECT_URL} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#17345c] px-6 py-3 font-bold text-white"><Github size={18} /> View public GitHub project</a></div>
        <div className="mt-10 overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 p-3 shadow-2xl"><video className="aspect-video w-full rounded-2xl bg-slate-900" controls poster="/media/ezattendance-landing.png"><source src="/media/ezattendance-demo.mp4" type="video/mp4" /></video><div className="flex items-center gap-2 px-3 py-3 text-sm text-slate-300"><PlayCircle size={17} className="text-[#d5be83]" /> EzAttendance guided demonstration</div></div>
        <div className="mt-6 grid gap-5 md:grid-cols-3">{[['/media/ezattendance-landing.png','Academic landing page'],['/media/ezattendance-student.png','Student attendance check-in'],['/media/ezattendance-admin.png','Educator and superuser dashboard']].map(([src,label]) => <figure key={src} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><img src={src} alt={label} className="aspect-video w-full object-cover object-top" /><figcaption className="p-4 text-sm font-bold text-[#102a4c]">{label}</figcaption></figure>)}</div>
      </div>
    </section>

    <section className="bg-white py-20" id="license">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-[.85fr_1.15fr] lg:px-10">
        <div><span className="inline-flex rounded-xl bg-[#17345c] p-3 text-white"><KeyRound size={24} /></span><h2 className="mt-6 font-serif text-4xl font-semibold text-[#102a4c]">Apply for a free evaluation license.</h2><p className="mt-4 leading-7 text-slate-600">EzAttendance includes a 90-day local evaluation. For commercial use, education deployment, licensing, or collaboration, contact Ejoe Tso.</p><a href={`mailto:${LICENSE_CONTACT_EMAIL}`} className="mt-6 inline-flex items-center gap-2 font-bold text-[#17345c]"><Mail size={18} /> {LICENSE_CONTACT_EMAIL}</a></div>
        <form name="license-inquiry" method="POST" data-netlify="true" className="grid gap-4 rounded-3xl border border-slate-200 bg-[#fbfaf7] p-7 shadow-sm sm:grid-cols-2"><input type="hidden" name="form-name" value="license-inquiry" /><label className="text-xs font-bold text-slate-600">NAME<input required name="name" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label><label className="text-xs font-bold text-slate-600">EMAIL<input required type="email" name="email" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label><label className="text-xs font-bold text-slate-600">ORGANISATION<input name="organisation" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label><label className="text-xs font-bold text-slate-600">USE CASE<select name="use-case" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal"><option>Education trial</option><option>Commercial use</option><option>Collaboration</option><option>Other</option></select></label><label className="text-xs font-bold text-slate-600 sm:col-span-2">MESSAGE<textarea name="message" rows={4} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label><button className="rounded-xl bg-[#17345c] px-6 py-3 font-bold text-white sm:col-span-2">Submit license inquiry</button></form>
      </div>
    </section>

    <footer className="bg-[#0b203b] py-10 text-slate-300"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-6 text-sm sm:flex-row lg:px-10"><p>© {new Date().getFullYear()} Ejoe Tso. All rights reserved.</p><p>EzAttendance · Evaluation and commercial licensing available via {LICENSE_CONTACT_EMAIL}</p></div></footer>
  </div>
);
