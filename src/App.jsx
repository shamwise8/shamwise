import { useEffect, useRef, useState } from "react";
import "./App.css";

const PROBLEMS = [
  { id: "bench", title: "The bench is taken", answer: "Swap it in two taps. You only see lifts your gym has the equipment for." },
  { id: "paste", title: "My program is stuck in a chat", answer: "Copy the text. IronMap spots it on your clipboard and turns it into sessions." },
  { id: "crew", title: "Nobody would notice if I skipped", answer: "Join a crew with a code. They see who checked in today, and so do you." },
];

const EVENTS = [
  { photo: "/home/money.jpg", alt: "Guests on a hotel lawn at night under string lights", title: "Money 20/20 side event", text: "April. Over 370 people asked for a place on this lawn. Guests rated it 4.86 out of 5." },
  { photo: "/home/halloween.jpg", alt: "A speaker on stage in front of a seated crowd under Halloween decorations", title: "Avalanche Halloween", text: "October, with Bitkub. Costumes, and an on-chain puzzle running through the night." },
  { photo: "/home/chula.jpg", alt: "Students at laptops watching a team present", title: "Hackathon at Chula", text: "September. One day to ship something, with builders from six universities." },
  { photo: "/home/seabw.jpg", alt: "Four speakers on a blue conference stage", title: "SEA Blockchain Week", text: "May. On the panel for Team1." },
  { photo: "/home/cubs.jpg", alt: "A group of students standing together after a workshop", title: "First Steps into Web3", text: "November, with Chula’s blockchain society. For people who had never tried any of it." },
];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plays a muted video only while it is on screen, and never under reduced motion. */
function useVisiblePlayback() {
  const video = useRef(null);
  useEffect(() => {
    const el = video.current;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !reducedMotion()) el.play().catch(() => {});
      else el.pause();
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return video;
}

function ScreenVideo({ src, poster, label }) {
  const video = useVisiblePlayback();
  return <video ref={video} src={src} poster={poster} muted loop playsInline aria-label={label} />;
}

/** Santi's settle screen. The orb video is one 8.2s breath (3s in, 5.2s out), drawn by the app's own renderer. */
function SantiWatch() {
  const video = useVisiblePlayback();
  const last = useRef(0);
  const [inhale, setInhale] = useState(true);
  const [bpm, setBpm] = useState(false);
  const onTime = e => {
    const now = e.currentTarget.currentTime;
    if (now < last.current) setBpm(shown => !shown); // every other breath shows the heart rate
    last.current = now;
    setInhale(now < 3);
  };
  return (
    <div className="watch" role="img" aria-label="Santi on Apple Watch: a glowing blue orb that swells as you inhale and shrinks as you exhale"><div className="scr"><video ref={video} src="/home/santi.mp4" poster="/home/santi.webp" muted loop playsInline onTimeUpdate={onTime}></video><svg viewBox="0 0 200 240" preserveAspectRatio="none"><rect x="5" y="5" width="190" height="230" rx="45" opacity=".12" /><path d="M100 5H150A45 45 0 0 1 195 50V190A45 45 0 0 1 150 235H118" opacity=".6" /></svg><span className="tm">2:41</span><span className="ck">9:41</span><span className={bpm ? "ft hr" : "ft"}>{bpm ? "● 62 bpm" : inhale ? "inhale" : "exhale"}</span></div></div>
  );
}

function RecallCard() {
  const [guess, setGuess] = useState("");
  const [reply, setReply] = useState("Hint: it’s lit up in a taxi window.");
  const check = e => {
    e.preventDefault();
    if (!guess.trim()) return;
    setReply(/free|avail|vacan|empty|unoccup/i.test(guess)
      ? "Yes. Free, as in available. So am I."
      : "Not quite. It means free, or available.");
  };
  return (
    <div className="card"><big lang="th">ว่าง</big><form onSubmit={check}><input value={guess} onChange={e => setGuess(e.target.value)} aria-label="What does ว่าง mean?" placeholder="In English?" autoComplete="off" autoCapitalize="off" /><button>Check</button></form><output>{reply}</output></div>
  );
}

export default function Shamwise() {
  const [problem, setProblem] = useState("bench");
  const reel = useRef(null);
  const step = direction => reel.current.scrollBy({
    left: direction * (reel.current.firstElementChild.offsetWidth + 14),
    behavior: reducedMotion() ? "auto" : "smooth",
  });
  const onReelKey = e => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (direction) { e.preventDefault(); step(direction); }
  };

  return (
    <>
      <header className="hero">
       <div className="txt">
        <nav aria-label="Main"><b>shamwise</b><a className="hide" href="#apps">Apps</a><a className="hide" href="#rooms">Events</a><a className="hide" href="#hire">Hire me</a><a href="#go">Contact</a></nav>
        <h1>I make things people show up for.</h1>
        <p>I’m Sam. I build apps and run events in Bangkok. The hard part of both is the same: getting someone to turn up on an ordinary Tuesday.</p>
        <div className="row"><a className="btn" href="#go">Start a project</a><span className="free"><span className="led" lang="th">ว่าง</span>Open for new projects</span></div>
       </div>
       <figure><img src="/home/padel.jpg" alt="A crowd with padel rackets around a giant blue penguin mascot on an indoor court" fetchPriority="high" /><div className="ph"><img src="/home/set.webp" alt="IronMap on a phone, logging a set of bench press" /></div><figcaption>Team1 × Pudgy Padel Night, May 2026</figcaption></figure>
      </header>
      <main>
      <section className="iron" id="apps">
       <div>
        <h2>The program isn’t the hard part.</h2>
        <p className="lead">Gym apps assume the day goes to plan. I built IronMap for the days it doesn’t. Pick what went wrong.</p>
        <div className="prob">
         {PROBLEMS.map(p => (
          <button key={p.id} type="button" aria-pressed={p.id === problem} onClick={() => setProblem(p.id)}>
           <strong>{p.title}</strong><span><i>{p.answer}</i></span>
          </button>
         ))}
        </div>
        <div className="stores"><a href="https://apps.apple.com/app/ironmap-your-gym-your-tribe/id6760124588"><img src="/home/appstore.svg" alt="Download IronMap on the App Store" /></a><a href="https://play.google.com/store/apps/details?id=com.ironmap.app"><img src="/home/play.svg" alt="Get IronMap on Google Play" /></a><span>Also on the Solana dApp Store. <a href="https://ironmap.shamwise.com">See IronMap</a></span></div>
       </div>
       <div className="ph"><ScreenVideo key={problem} src={`/home/${problem}.mp4`} poster={`/home/${problem}.webp`} label="IronMap screen recording" /></div>
      </section>

      <section className="apps" aria-label="More apps">
       <article className="cp"><div className="v"><img src="/home/coachproof.jpg" alt="CoachProof app icon" /></div><h3>CoachProof</h3><p>Weight coaches do great work, then dig through LINE chats to prove it. This keeps every client’s measurements and before-and-after photos one tap away.</p><a href="https://coachproof.vercel.app">Join the iOS beta</a></article>
       <article className="sa"><div className="v"><SantiWatch /></div><h3>Santi</h3><p>Being told to calm down never helped anyone. Your watch taps out a slower breath, then shows you your heart rate coming down.</p><a href="https://santi-theta.vercel.app">Coming to Apple Watch</a></article>
       <article className="ei"><div className="v"><div className="score"><div><span>International Custard Pudding</span><b>132</b></div><div><span>G.Fitness</span><b>127</b></div></div></div><h3>EIS Chill Pai Nai</h3><p>A friendly basketball league still deserves real stats. Standings, box scores and player cards for all of season one, down to this final.</p><a href="https://eis-league.vercel.app">See season one</a></article>
       <article className="re"><div className="v"><RecallCard /></div><h3>Recall</h3><p>You remember a word by almost forgetting it. Recall brings Thai and Spanish words back at that moment.</p><a href="https://playrecall.vercel.app">Play Recall</a></article>
      </section>

      <section className="rooms" id="rooms">
       <div className="top"><h2>Free events are easy to skip. Most people don’t skip ours.</h2><div><p>I lead Team1 Thailand, Avalanche’s builder community here. A sign-up costs nothing, so I care about who walks in.</p><p>That’s why we pick rooms worth leaving home for, and build the guest list by hand.</p></div></div>
       <div className="bars" role="img" aria-label="2,000 people registered and 1,400 came, a 70 percent show-up rate. Most free events sit near half."><div className="a">2,000 signed up in six months</div><div className="b">1,400 came</div><small>Most free events stop near here</small></div>
        <div className="reel" ref={reel} tabIndex={0} role="region" aria-label="Event photos" onKeyDown={onReelKey}>
         {EVENTS.map(e => (
          <figure key={e.title}><img src={e.photo} alt={e.alt} loading="lazy" /><figcaption><b>{e.title}</b>{e.text}</figcaption></figure>
         ))}
        </div>
       <div className="ctl"><div><button type="button" onClick={() => step(-1)} aria-label="Previous photo"><svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3"><path d="M14 4l-7 7 7 7" /></svg></button><button type="button" onClick={() => step(1)} aria-label="Next photo"><svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3"><path d="M8 4l7 7-7 7" /></svg></button></div><a href="https://luma.com/team1th">Come to the next one</a><a href="/mediakit">Sponsor an event</a></div>
      </section>

      <section className="hm"><div><h2>Talent isn’t only in Bangkok.</h2><p>So I co-founded Hmong Cyber, in the hills of Phitsanulok. Over three seasons, 50+ volunteers taught coding, media, cooking and hospitality to more than 100 young people from Hmong communities.</p></div><img src="/home/hmong.jpg" alt="Five young men around a table with laptops, misty green mountains behind them" loading="lazy" /></section>

      <section className="hire" id="hire"><img src="/home/sam.jpg" alt="Sam speaking into a microphone at a Team1 event" loading="lazy" /><div><h2>You talk to me, and I build it.</h2><dl>
       <div><dt>Apps</dt><dd>iPhone, Apple Watch and Android. I ship my own to the same stores, so I know where the last mile hurts.</dd></div>
       <div><dt>Websites</dt><dd>Sites, web apps and LINE bots for the Thai market, where your customers message before they buy.</dd></div>
       <div><dt>Events</dt><dd>Workshops, launches and side events in Bangkok, from forty seats to two hundred.</dd></div></dl></div></section>

      <section className="go" id="go"><div className="in"><div className="c"><h2>Where to?</h2><p>No long forms. Send a message and we’ll work out if it’s a good fit.</p><div className="row"><a className="btn y" href="https://t.me/shamwise8">Message me on Telegram</a></div>
       <ul><li><a href="https://line.me/ti/p/~shamfaad">LINE: shamfaad</a></li><li><a href="mailto:shamwise8@gmail.com">shamwise8@gmail.com</a></li><li><a href="https://x.com/shamwise8">@shamwise8 on X</a></li></ul></div>
      <svg viewBox="0 0 640 470" role="img" aria-label="A pink Bangkok taxi at night with a red sign in the window reading ว่าง, which means free">
      <defs><linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#3b2350" /><stop offset="1" stopColor="#12071a" /></linearGradient><linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff77b3" /><stop offset="1" stopColor="#e83f88" /></linearGradient><linearGradient id="bm" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff3b8" stopOpacity=".55" /><stop offset="1" stopColor="#fff3b8" stopOpacity="0" /></linearGradient><clipPath id="ws"><path d="M196 92Q320 74 444 92Q470 138 486 192Q320 176 154 192Q170 138 196 92Z" /></clipPath></defs>
      <ellipse cx="320" cy="424" rx="270" ry="24" fill="#0d0513" />
      <path d="M92 392h84v24q0 14-14 14h-54q-16 0-16-16zM464 392h84v22q0 16-16 16h-54q-14 0-14-14z" fill="#0a0410" />
      <path d="M118 196q-46-14-54 6-4 20 12 26l44 2zM522 196q46-14 54 6 4 20-12 26l-44 2z" fill="#d23379" />
      <path d="M184 82Q320 58 456 82Q492 134 510 200L556 236Q578 256 578 300V386Q578 406 556 406H84Q62 406 62 386V300Q62 256 84 236L130 200Q148 134 184 82Z" fill="url(#bd)" />
      <path d="M196 92Q320 74 444 92Q470 138 486 192Q320 176 154 192Q170 138 196 92Z" fill="url(#gl)" />
      <g clipPath="url(#ws)"><path d="M380 60L300 210h54L440 60z" fill="#fff" opacity=".07" /><path d="M226 200v-34q0-20 20-20h26q20 0 20 20v34zM352 200v-34q0-20 20-20h26q20 0 20 20v34z" fill="#0c0412" /><path d="M320 78v22" stroke="#0c0412" strokeWidth="4" /><rect x="296" y="98" width="48" height="13" rx="5" fill="#0c0412" /></g>
      <rect x="176" y="128" width="112" height="54" rx="7" fill="#170403" stroke="#4a1612" strokeWidth="3" /><text x="232" y="168" textAnchor="middle" fontFamily="Mitr,Noto Sans Thai,sans-serif" fontWeight="600" fontSize="36" fill="#ff4a33">ว่าง</text>
      <path d="M94 240Q320 204 546 240" fill="none" stroke="#ffb0d3" strokeWidth="4" strokeLinecap="round" />
      <path d="M196 226Q184 262 190 292M444 226Q456 262 450 292" fill="none" stroke="#c92f74" strokeWidth="3" strokeLinecap="round" />
      <path d="M78 268Q132 262 184 296Q176 318 140 318Q92 316 78 300ZM562 268Q508 262 456 296Q464 318 500 318Q548 316 562 300Z" fill="#fffbe6" /><circle cx="118" cy="293" r="15" fill="#ffe27a" /><circle cx="522" cy="293" r="15" fill="#ffe27a" />
      <path d="M200 298H440L428 330H212Z" fill="#2a0a1c" /><path d="M206 309H434M210 320H430" stroke="#8d7a86" strokeWidth="3" />
      <path d="M62 346H578" stroke="#c92f74" strokeWidth="3" /><path d="M176 372H464L452 396H188Z" fill="#2a0a1c" />
      <rect x="246" y="342" width="148" height="42" rx="4" fill="#ffd91a" stroke="#1c0714" strokeWidth="3" /><text x="320" y="371" textAnchor="middle" fontFamily="Mitr,sans-serif" fontWeight="600" fontSize="23" fill="#1c0714">sham 8888</text>
      <circle cx="104" cy="368" r="10" fill="#fff3b8" /><circle cx="536" cy="368" r="10" fill="#fff3b8" />
      <path d="M242 66L254 30Q256 24 262 24H378Q384 24 386 30L398 66Z" fill="#ffd91a" /><text x="320" y="55" textAnchor="middle" fontFamily="Mitr,sans-serif" fontWeight="600" fontSize="23" fill="#1c0714">TAXI-METER</text>
      <path d="M84 318L-20 470H200L176 318ZM464 318L440 470H660L556 318Z" fill="url(#bm)" />
      </svg></div></section>
      </main>
      <footer><span>Shamwise Studios, Bangkok</span><a href="/team1thailand">Team1 Thailand</a><a href="/mediakit">Media kit</a><a href="/links">All links</a></footer>
    </>
  );
}
