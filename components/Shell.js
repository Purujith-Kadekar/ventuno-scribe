'use client';
import { useState } from 'react';
import Sidebar from './Sidebar';

export default function Shell({ blog, voice, plannerUrl, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="shell">
      <Sidebar blog={blog} voice={voice} plannerUrl={plannerUrl} mobileOpen={open} closeMobile={() => setOpen(false)} />
      <div className="main">
        <div className="topbar"><button className="burger" onClick={() => setOpen(!open)} aria-label="Menu">☰</button><span id="crumb" /></div>
        {children}
      </div>
    </div>
  );
}
