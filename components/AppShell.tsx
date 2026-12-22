'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {BookOpenCheck,Bookmark,ChartNoAxesCombined,Compass,Eye,History,Home,Menu,PanelLeftClose,PanelLeftOpen,NotebookText,RotateCcw,Target,Trophy,XCircle,X} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {UserMenu} from './UserMenu';
import {ThemeToggle} from './ThemeToggle';
const nav=[['/','Dashboard',Home],['/practice','Practice',Target],['/history','History',History],['/browse','Browse',Eye],['/subjects','Subjects',BookOpenCheck],['/other','Non-GATE',Compass],['/bookmarks','Bookmarks',Bookmark],['/incorrect','Incorrect',XCircle],['/revision','Revision',RotateCcw],['/statistics','Statistics',ChartNoAxesCombined],['/achievements','Achievements',Trophy]] as const;
const SIDEBAR_KEY = 'gate.sidebar.collapsed';

export function AppShell({children}:{children:React.ReactNode}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  useEffect(() => {
    try { setCollapsed(localStorage.getItem(SIDEBAR_KEY) === 'true'); } catch {}
    const desktop = matchMedia('(min-width: 1001px)');
    const reset = () => setOpen(false);
    desktop.addEventListener('change', reset);
    return () => desktop.removeEventListener('change', reset);
  }, []);
  useEffect(() => {
    if (open) closeButton.current?.focus();
  }, [open]);

  function closeDrawer() {
    setOpen(false);
    menuButton.current?.focus();
  }
  function toggle() {
    setCollapsed(!collapsed);
    try { localStorage.setItem(SIDEBAR_KEY, String(!collapsed)); } catch {}
  }

  return <div className={collapsed ? 'app compact-nav' : 'app'}
    onKeyDown={e => { if (open && e.key === 'Escape') closeDrawer(); }}>
    {open && <button className="drawer-shade" tabIndex={-1} aria-label="Dismiss menu" onClick={closeDrawer}/>}
    <aside id="navigation" className={open ? 'sidebar open' : 'sidebar'}>
      <div className="brand">
        <div className="brand-mark">G</div>
        <div className="brand-copy"><b>GATE Practice</b><span>PYQ Engine</span></div>
        <button ref={closeButton} className="icon-btn mobile-only" aria-label="Close menu" onClick={closeDrawer}><X size={18}/></button>
      </div>
      <nav aria-label="Main">
        {nav.map(([href,label,Icon]) => <Link key={href} href={href} onClick={()=>setOpen(false)}
          className={path===href?'active':''} aria-current={path===href?'page':undefined}
          title={label} aria-label={label}><Icon size={18}/><span>{label}</span></Link>)}
        <a href="/notes/index.html" onClick={()=>setOpen(false)} title="Notes" aria-label="Notes"><NotebookText size={18}/><span>Notes</span></a>
      </nav>
      <div className="sidebar-bottom"><div className="mobile-only" style={{padding:'6px 12px'}}><ThemeToggle/></div></div>
    </aside>
    <div className="main" inert={open}>
      <header className="topbar">
        <button ref={menuButton} className="icon-btn mobile-only" aria-controls="navigation" aria-expanded={open}
          aria-label="Open menu" onClick={()=>setOpen(true)}><Menu size={18}/></button>
        <div className="crumb">
          <button className="icon-btn nav-toggle" aria-controls="navigation" aria-expanded={!collapsed}
            title={toggleLabel} aria-label={toggleLabel} onClick={toggle}>
            {collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}
          </button>
          GATE CSE <span>· Practice Engine</span>
        </div>
        <div className="top-actions"><span className="status-dot"/> <ThemeToggle/> <UserMenu/></div>
        <div className="mobile-only"><UserMenu/></div>
      </header>
      <main>{children}</main>
    </div>
  </div>;
}
