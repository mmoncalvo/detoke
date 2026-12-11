import { LogIn, ReceiptText, Search, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BrandMark } from '@/components/common/BrandMark';
import { SocialLinks } from '@/components/common/SocialLinks';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { CartSheet } from '@/components/layout/CartSheet';
import { EmailVerificationBanner } from '@/components/layout/EmailVerificationBanner';
import { ImpersonationBanner } from '@/components/layout/ImpersonationBanner';
import { SearchDialog } from '@/components/layout/SearchDialog';
import { LocationButton } from '@/components/location/LocationButton';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useRecentOrders } from '@/hooks/useRecentOrders';
import { isActive } from '@/lib/recentOrders';

/** Navbar items change color softly on hover, with no button box; keyboard focus keeps a discreet ring. */
const NAV_LINK = 'whitespace-nowrap rounded-md px-1.5 py-2 min-[420px]:px-2 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:px-3';
/** after: widens the touch area of the small navbar icons to about 44px without changing the layout. */
const NAV_ICON = 'relative after:absolute after:-inset-1 after:content-[""] text-muted-foreground transition-colors duration-200 hover:bg-transparent hover:text-foreground dark:hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring/40';
const navLinkClass = (isActive: boolean) => `${NAV_LINK} ${isActive ? 'text-primary hover:text-primary/80' : 'text-muted-foreground hover:text-foreground'}`;
import { Awning } from '@/components/common/Awning';
import { PublicUserMenu } from '@/components/layout/PublicUserMenu';

export default function PublicLayout() {
  const { user } = useAuth();
  const { count, setOpen } = useCart();
  const [searchOpen, setSearchOpen] = useState(false);
  const recent = useRecentOrders();
  const activeOrders = recent.filter(isActive).length;
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-svh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">Saltar al contenido</a>
      <header className="sticky top-0 z-40 border-b bg-navbar/95 backdrop-blur">
        <ImpersonationBanner />
        <div className="mx-auto flex h-16 max-w-page items-center gap-1 px-3 min-[420px]:px-4 sm:gap-2">
          <BrandMark compact />
          <nav className="ml-2 flex shrink-0 min-[420px]:ml-4 sm:ml-6" aria-label="Principal">
            <NavLink to="/explorar" className={({ isActive }) => navLinkClass(isActive)}>Explorar</NavLink>
            <NavLink to="/nosotros" className={({ isActive }) => `hidden md:inline-block ${navLinkClass(isActive)}`}>Nosotros</NavLink>
            <NavLink to="/contact" className={({ isActive }) => `hidden md:inline-block ${navLinkClass(isActive)}`}>Contacto</NavLink>
          </nav>

          <button
            onClick={() => setSearchOpen(true)}
            className="ml-auto hidden h-10 w-72 items-center gap-2 cursor-pointer rounded-lg border border-border/60 bg-navbar-search px-3 text-sm text-muted-foreground outline-none transition-colors duration-200 hover:border-primary/30 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 lg:flex"
          >
            <Search className="size-4" />
            <span className="flex-1 text-left">Buscar en el barrio</span>
            <kbd className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium">⌘K</kbd>
          </button>

          <div className="ml-auto lg:ml-2 flex items-center justify-between gap-0.5 min-[420px]:gap-1">
            <LocationButton className={NAV_ICON} />
            <Button variant="ghost" size="icon" className={`size-8 min-[420px]:size-9 lg:hidden ${NAV_ICON}`} aria-label="Buscar" onClick={() => setSearchOpen(true)}><Search className="size-5" /></Button>
            <ThemeToggle className={`size-8 min-[420px]:size-9 sm:size-10 ${NAV_ICON}`} />
            {recent.length > 0 && (
              <Button asChild variant="ghost" size="icon" className={`relative size-8 min-[420px]:size-9 sm:size-10 ${NAV_ICON}`}>
                <Link to="/mis-pedidos" aria-label={activeOrders ? `Mis pedidos, ${activeOrders} en curso` : 'Mis pedidos'} title="Mis pedidos">
                  <ReceiptText className="size-5" />
                  {activeOrders > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">{activeOrders}</span>}
                </Link>
              </Button>
            )}
            <Button variant="ghost" size="icon" className={`relative size-8 min-[420px]:size-9 sm:size-10 ${NAV_ICON}`} aria-label={`Ver pedido, ${count} productos`} onClick={() => setOpen(true)}>
              <ShoppingBag className="size-5" />
              {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-tomato px-1 text-[11px] font-bold text-tomato-foreground">{count}</span>}
            </Button>
            {user ? (
              <PublicUserMenu />
            ) : (
              <Button asChild variant="outline" className="ml-1 size-8 min-[420px]:size-9 p-0 transition-colors duration-200 hover:border-primary/40 hover:bg-transparent hover:text-primary dark:hover:bg-transparent sm:h-10 sm:w-auto sm:px-4"><Link to="/login" aria-label="Ingresar"><LogIn className="sm:hidden" /> <span className="hidden sm:inline">Ingresar</span></Link></Button>
            )}
          </div>
        </div>
      </header>
      {/* Not sticky: a reminder, it scrolls away with the page. */}
      <EmailVerificationBanner />

      <main id="main" className="flex-1"><Outlet /></main>

      <footer className="relative mt-16 bg-sidebar text-sidebar-foreground">
        <div className="noise-layer" aria-hidden />
        <Awning className="relative" />
        <div className="relative mx-auto flex max-w-page flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <BrandMark inverted />
            <SocialLinks />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link to="/explorar" className="hover:text-sidebar-accent-foreground">Explorar</Link>
            <Link to="/register?type=business" className="hover:text-sidebar-accent-foreground">Sumá tu negocio</Link>
            <Link to="/nosotros" className="hover:text-sidebar-accent-foreground">Nosotros</Link>
            <Link to="/contact" className="hover:text-sidebar-accent-foreground">Contacto</Link>
          </div>
        </div>
      </footer>

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
      <CartSheet />
    </div>
  );
}
