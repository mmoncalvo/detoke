import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PageLoader } from '@/components/common/States';
import { useAuth } from '@/context/AuthContext';
import PublicLayout from '@/layouts/PublicLayout';
import { OrderAlertsProvider } from '@/context/OrderAlertsContext';
import { RecentOrdersWatcher } from '@/components/orders/RecentOrders';
import { AccountSync } from '@/components/auth/AccountSync';
import { ThemeSync } from '@/components/auth/ThemeSync';
import { PushSync } from '@/components/auth/PushSync';

const Home = lazy(() => import('@/pages/Home'));
const Explore = lazy(() => import('@/pages/Explore'));
const BusinessPage = lazy(() => import('@/pages/BusinessPage'));
const Checkout = lazy(() => import('@/pages/Checkout'));
const OrderPage = lazy(() => import('@/pages/OrderPage'));
const MyOrders = lazy(() => import('@/pages/MyOrders'));
const Orders = lazy(() => import('@/pages/dashboard/Orders'));
const Contact = lazy(() => import('@/pages/Contact'));
const About = lazy(() => import('@/pages/About'));
const CustomerAccount = lazy(() => import('@/pages/CustomerAccount'));
// Development only: the dead branch (and the page) is left out of the production build.
const LogoPreview = import.meta.env.DEV ? lazy(() => import('@/pages/dev/LogoPreview')) : null;
const Login = lazy(() => import('@/pages/Login'));
const Register = lazy(() => import('@/pages/Register'));
const AuthCallback = lazy(() => import('@/pages/AuthCallback'));
const VerifyEmail = lazy(() => import('@/pages/VerifyEmail'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const DashboardLayout = lazy(() => import('@/layouts/DashboardLayout'));
const Overview = lazy(() => import('@/pages/dashboard/Overview'));
const Products = lazy(() => import('@/pages/dashboard/Products'));
const BusinessProfile = lazy(() => import('@/pages/dashboard/BusinessProfile'));
const Hours = lazy(() => import('@/pages/dashboard/Hours'));
const Gallery = lazy(() => import('@/pages/dashboard/Gallery'));
const DeliveryPayments = lazy(() => import('@/pages/dashboard/DeliveryPayments'));
const Account = lazy(() => import('@/pages/dashboard/Account'));
const Membership = lazy(() => import('@/pages/dashboard/Membership'));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const { pathname } = useLocation();
  if (isLoading) return <PageLoader />;
  return user ? <>{children}</> : <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
}

export default function App() {
  return (
    <OrderAlertsProvider>
    <RecentOrdersWatcher />
    <AccountSync />
    <ThemeSync />
    <PushSync />
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="explorar" element={<Explore />} />
          <Route path="negocio/:slug" element={<BusinessPage />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="pedido/:code" element={<OrderPage />} />
          <Route path="mis-pedidos" element={<MyOrders />} />
          <Route path="contact" element={<Contact />} />
          <Route path="nosotros" element={<About />} />
          <Route path="verificar-email" element={<VerifyEmail />} />
          <Route path="mi-cuenta" element={<RequireAuth><CustomerAccount /></RequireAuth>} />
          <Route path="about" element={<Navigate to="/nosotros" replace />} />
          {LogoPreview && <Route path="dev/logo" element={<LogoPreview />} />}
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="dashboard" element={<RequireAuth><DashboardLayout /></RequireAuth>}>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders />} />
          <Route path="products" element={<Products />} />
          <Route path="business" element={<BusinessProfile />} />
          <Route path="hours" element={<Hours />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="delivery" element={<DeliveryPayments />} />
          <Route path="membership" element={<Membership />} />
          <Route path="account" element={<Account />} />
        </Route>
      </Routes>
    </Suspense>
    </OrderAlertsProvider>
  );
}
