import React, { useState } from 'react';
import { ArrowRight, BadgeCheck, BarChart3, BookOpen, Building2, CheckCircle2, Clock3, Cloud, Github, GraduationCap, KeyRound, Laptop, LockKeyhole, Mail, PlayCircle, QrCode, Quote, Server, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { GITHUB_PROJECT_URL, LICENSE_CONTACT_EMAIL } from '../lib/licensing';

type LandingPageProps = {
  onStudentAccess: () => void;
  onStaffAccess: () => void;
};

const LicenseInquiryForm: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus('sending');
    const form = event.currentTarget;
    try {
      const body = new URLSearchParams(new FormData(form) as any).toString();
      const response = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (!response.ok) throw new Error('Submission failed');
      form.reset();
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  return (
    <form name="license-inquiry" method="POST" data-netlify="true" onSubmit={submit} className="grid gap-4 rounded-3xl border border-slate-200 bg-[#fbfaf7] p-7 shadow-sm sm:grid-cols-2">
      <input type="hidden" name="form-name" value="license-inquiry" />
      <label className="text-xs font-bold text-slate-600">NAME<input required name="name" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label>
      <label className="text-xs font-bold text-slate-600">ACADEMIC EMAIL<input required type="email" name="email" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label>
      <label className="text-xs font-bold text-slate-600">INSTITUTION<input required name="organisation" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label>
      <label className="text-xs font-bold text-slate-600">REQUEST<select name="use-case" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal"><option>Free 90-day academic license</option><option>Education deployment</option><option>Commercial use</option><option>Research collaboration</option></select></label>
      <label className="text-xs font-bold text-slate-600 sm:col-span-2">COURSE OR PROJECT DETAILS<textarea required name="message" rows={4} placeholder="Tell us your institution, course, expected users, and intended trial date." className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal" /></label>
      {status === 'sent' && <p className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 sm:col-span-2">Thank you. Your free academic license request has been submitted to EzAttendance.</p>}
      {status === 'error' && <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700 sm:col-span-2">The form could not be submitted. Please email {LICENSE_CONTACT_EMAIL}.</p>}
      <button disabled={status === 'sending'} className="rounded-xl bg-[#17345c] px-6 py-3 font-bold text-white disabled:opacity-60 sm:col-span-2">{status === 'sending' ? 'Submitting…' : 'Apply for a free academic license'}</button>
      <p className="text-xs leading-5 text-slate-500 sm:col-span-2">Applications are delivered securely through the hosted Netlify form. Academic use is reviewed separately from commercial licensing.</p>
    </form>
  );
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

    <section className="border-b border-slate-200 bg-white py-10">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 md:grid-cols-4 lg:mx-auto">
        {[
          ['90 days', 'Free educator cloud trial'],
          ['3 roles', 'Student, educator, superuser'],
          ['250 rows', 'Per bulk schedule import'],
          ['A$0', 'Verified education self-hosting']
        ].map(([value, label]) => <div key={label} className="bg-[#fbfaf7] p-6 text-center sm:p-8"><p className="font-serif text-3xl font-bold text-[#102a4c]">{value}</p><p className="mt-2 text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p></div>)}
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

    <section className="border-y border-slate-200 bg-[#102a4c] py-20 text-white" id="get-started">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d5be83]">Start using EzAttendance</p><h2 className="mt-4 font-serif text-4xl font-semibold">Choose cloud trial or deploy on your campus network.</h2><p className="mt-4 max-w-2xl leading-7 text-slate-300">Academic staff can begin with Google sign-in for a personal 90-day educator workspace, or request a free institutional evaluation license below.</p></div>
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <article className="rounded-3xl border border-white/15 bg-white/5 p-7 sm:p-9"><Cloud className="text-[#d5be83]" size={28} /><h3 className="mt-5 text-2xl font-bold">Cloud trial</h3><ol className="mt-6 space-y-4 text-sm leading-6 text-slate-200"><li><strong className="text-white">1.</strong> Select Educator & superuser login.</li><li><strong className="text-white">2.</strong> Continue with a verified Google account to create your educator trial.</li><li><strong className="text-white">3.</strong> Add course schedules, activate a session, and share the student QR code.</li></ol><button onClick={onStaffAccess} className="mt-8 rounded-xl bg-white px-6 py-3 font-bold text-[#102a4c]">Start educator cloud trial</button></article>
          <article className="rounded-3xl border border-white/15 bg-white/5 p-7 sm:p-9"><Laptop className="text-[#d5be83]" size={28} /><h3 className="mt-5 text-2xl font-bold">Campus or local deployment</h3><ol className="mt-6 space-y-4 text-sm leading-6 text-slate-200"><li><strong className="text-white">1.</strong> Download the Docker package from GitHub.</li><li><strong className="text-white">2.</strong> Configure the campus LAN URL and start the persistent database.</li><li><strong className="text-white">3.</strong> Apply below for a free 90-day academic license and follow the implementation guide.</li></ol><a href={GITHUB_PROJECT_URL} target="_blank" rel="noreferrer" className="mt-8 inline-flex rounded-xl border border-white/30 px-6 py-3 font-bold text-white">Open deployment package</a></article>
        </div>
      </div>
    </section>

    <section className="bg-white py-24" id="outcomes">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a77c22]">A stronger case for change</p><h2 className="mt-4 font-serif text-4xl font-semibold text-[#102a4c] sm:text-5xl">Turn attendance from an administrative task into trustworthy academic evidence.</h2><p className="mt-6 text-lg leading-8 text-slate-600">EzAttendance gives leadership a clearer operational picture while keeping the student experience quick and the educator workflow practical.</p><button onClick={onStaffAccess} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#17345c] px-6 py-3 font-bold text-white">Start a stakeholder pilot <ArrowRight size={17} /></button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              [ShieldCheck, 'Defensible records', 'Course, session, time, lecturer, identity, signature, location and exception indicators remain connected in one audit trail.'],
              [BarChart3, 'Faster intervention', 'Educators can identify attendance patterns and lateness while a class is still active—not after the semester ends.'],
              [Users, 'Clear accountability', 'Course-scoped educator rights and institution-wide superuser oversight reduce ambiguity around ownership.'],
              [Sparkles, 'Lower adoption friction', 'QR access, Google educator onboarding and copy-paste schedules help teams move from pilot to classroom quickly.']
            ].map(([Icon, title, copy]: any) => <article key={title} className="rounded-2xl border border-slate-200 bg-[#fbfaf7] p-6"><Icon size={22} className="text-[#a77c22]" /><h3 className="mt-5 font-bold text-[#102a4c]">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{copy}</p></article>)}
          </div>
        </div>
      </div>
    </section>

    <section className="border-y border-slate-200 bg-[#f7f5ef] py-24" id="pricing">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="mx-auto max-w-3xl text-center"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a77c22]">Education-first pricing</p><h2 className="mt-4 font-serif text-4xl font-semibold text-[#102a4c] sm:text-5xl">Start freely. Scale predictably.</h2><p className="mt-5 leading-7 text-slate-600">A transparent model shaped around common cloud-platform patterns: a useful free entry point, a flat departmental tier, and tailored institutional deployment.</p></div>
        <div className="mt-14 grid gap-6 lg:grid-cols-4">
          {[
            { icon: GraduationCap, eyebrow: 'Education license', name: 'Self-hosted Academic', price: 'A$0', cadence: 'platform fee', highlight: false, copy: 'For verified schools, colleges, universities and academic research teams running EzAttendance on their own infrastructure.', capacity: 'Unlimited local users*', features: ['Docker deployment package', 'Dynamic campus LAN QR access', 'Institution-controlled SQLite data', 'Course, schedule and educator management'], action: 'Apply for education license', href: '#license' },
            { icon: Cloud, eyebrow: 'Individual pilot', name: 'Cloud Trial', price: 'A$0', cadence: 'for 90 days', highlight: false, copy: 'For an educator validating the workflow with a real class before an institutional decision.', capacity: '1 educator · pilot cohort', features: ['Google educator sign-up', 'Persistent cloud database', 'Student QR check-in', 'Attendance dashboard and exports'], action: 'Start free cloud trial', click: onStaffAccess },
            { icon: Building2, eyebrow: 'Most popular', name: 'Department Cloud', price: 'A$39', cadence: 'AUD / month', highlight: true, copy: 'For teaching teams that want managed access without operating their own attendance server.', capacity: '10 educators · 1,000 students', features: ['Everything in Cloud Trial', 'Shared departmental oversight', 'Priority email support', 'Managed updates and backups'], action: 'Request department access', href: '#license' },
            { icon: Server, eyebrow: 'Institution', name: 'Campus', price: 'Custom', cadence: 'annual agreement', highlight: false, copy: 'For multi-department governance, deployment planning, collaboration or tailored commercial requirements.', capacity: 'Multi-campus capacity', features: ['Institution-wide superuser model', 'Deployment and onboarding support', 'Custom capacity and integrations', 'Commercial and collaboration terms'], action: 'Discuss campus deployment', href: '#license' }
          ].map((plan: any) => <article key={plan.name} className={`relative flex flex-col rounded-3xl border p-7 ${plan.highlight ? 'border-[#a77c22] bg-[#102a4c] text-white shadow-2xl' : 'border-slate-200 bg-white text-slate-900 shadow-sm'}`}>
            {plan.highlight && <span className="absolute -top-3 right-6 rounded-full bg-[#d5be83] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#102a4c]">Recommended</span>}
            <plan.icon size={25} className={plan.highlight ? 'text-[#d5be83]' : 'text-[#17345c]'} /><p className={`mt-5 text-[10px] font-black uppercase tracking-[0.18em] ${plan.highlight ? 'text-[#d5be83]' : 'text-[#a77c22]'}`}>{plan.eyebrow}</p><h3 className="mt-2 text-xl font-bold">{plan.name}</h3><div className="mt-5"><span className="font-serif text-4xl font-bold">{plan.price}</span><span className={`ml-2 text-xs ${plan.highlight ? 'text-slate-300' : 'text-slate-500'}`}>{plan.cadence}</span></div><p className={`mt-5 text-sm leading-6 ${plan.highlight ? 'text-slate-300' : 'text-slate-600'}`}>{plan.copy}</p><p className={`mt-5 rounded-xl p-3 text-center text-xs font-bold ${plan.highlight ? 'bg-white/10 text-white' : 'bg-[#f7f5ef] text-[#102a4c]'}`}>{plan.capacity}</p><ul className="mt-6 flex-1 space-y-3">{plan.features.map((feature: string) => <li key={feature} className="flex gap-2 text-sm"><CheckCircle2 size={16} className={plan.highlight ? 'text-[#d5be83]' : 'text-emerald-700'} />{feature}</li>)}</ul>{plan.click ? <button onClick={plan.click} className={`mt-7 rounded-xl px-4 py-3 text-sm font-bold ${plan.highlight ? 'bg-white text-[#102a4c]' : 'bg-[#17345c] text-white'}`}>{plan.action}</button> : <a href={plan.href} className={`mt-7 rounded-xl px-4 py-3 text-center text-sm font-bold ${plan.highlight ? 'bg-white text-[#102a4c]' : 'bg-[#17345c] text-white'}`}>{plan.action}</a>}
          </article>)}
        </div>
        <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600"><BadgeCheck className="mr-2 inline text-emerald-700" size={18} /><strong className="text-[#102a4c]">Education commitment:</strong> verified academic organisations may self-host without a platform subscription fee. Infrastructure, implementation, premium support, commercial use and custom integration services may be quoted separately. Department pricing is launch pricing in AUD and excludes GST where applicable.</div>
      </div>
    </section>

    <section className="bg-white py-24" id="perspectives">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a77c22]">Stakeholder perspectives</p><h2 className="mt-4 font-serif text-4xl font-semibold text-[#102a4c]">A value story for every seat at the table.</h2></div><p className="max-w-md text-sm leading-6 text-slate-500">Representative perspectives illustrate the intended pilot experience. Named institutional testimonials will only be published with permission.</p></div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            ['Academic leader', '“I need attendance evidence that is visible across teaching teams, but still respects course-level responsibility.”', 'Governance and institutional oversight'],
            ['Course educator', '“I want to activate a class, display one QR code and see the attendance picture without managing another complicated system.”', 'Fast classroom operation'],
            ['Student services team', '“A consistent record helps us move from assumptions to timely, documented student-support conversations.”', 'Earlier learner engagement']
          ].map(([role, quote, outcome]) => <figure key={role} className="rounded-3xl border border-slate-200 bg-[#fbfaf7] p-7"><Quote size={28} className="text-[#c6a968]" /><blockquote className="mt-6 font-serif text-xl leading-8 text-[#102a4c]">{quote}</blockquote><figcaption className="mt-7 border-t border-slate-200 pt-5"><p className="font-bold text-[#102a4c]">{role}</p><p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">{outcome}</p></figcaption></figure>)}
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
        <LicenseInquiryForm />
      </div>
    </section>

    <footer className="bg-[#0b203b] py-10 text-slate-300"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-6 text-sm sm:flex-row lg:px-10"><p>© {new Date().getFullYear()} Ejoe Tso. All rights reserved.</p><p>EzAttendance · Evaluation and commercial licensing available via {LICENSE_CONTACT_EMAIL}</p></div></footer>
  </div>
);
