import React, { useState, useEffect, lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";

import Layout from "./components/layout";
import ScrollToTop from "./components/common/ScrollToTop";
import RouteMeta from "./components/common/RouteMeta";
import { ToastProvider } from "./components/common/Toast";
import GlobalLoader from "./components/common/GlobalLoader";
import ErrorBoundary from "./components/common/ErrorBoundary";
import PageSkeletonLoader from "./components/common/PageSkeletonLoader";
import { loadRoute, notFoundLoader, prefetchRoute, prefetchAllRoutes } from "./routeLoaders";

// Lazy-loaded Page Chunks
const page = (path) => lazy(() => loadRoute(path));
const Home = page("/");
const GeneLookup = page("/tra-cuu-gen");
const About = page("/gioi-thieu");
const Varieties = page("/giong-cay");
const Diseases = page("/benh-cay");
const Contact = page("/lien-he");
const TermsOfUse = page("/dieu-khoan-su-dung");
const PrivacyPolicy = page("/chinh-sach-bao-mat");
const CookieSettings = page("/cai-dat-cookie");
const PrimerDesign = page("/thiet-ke-moi");
const Blast = page("/blast");
const ChatAI = page("/tro-chuyen-ai");
const Guide = page("/huong-dan");
const News = page("/tin-moi");
const Documents = page("/tai-lieu");
const NotFound = lazy(notFoundLoader);

// Warm a page chunk as soon as the user hovers, focuses or touches a link to it.
function usePrefetchOnIntent() {
  useEffect(() => {
    prefetchAllRoutes();
    const onIntent = (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || a.origin !== window.location.origin) return;
      prefetchRoute(a.pathname);
    };
    const events = ["pointerover", "touchstart", "focusin"];
    events.forEach((n) => document.addEventListener(n, onIntent, { passive: true }));
    return () => events.forEach((n) => document.removeEventListener(n, onIntent));
  }, []);
}

function AnimatedRoutes() {
  const location = useLocation();
  const [firstKey] = useState(location.key);
  usePrefetchOnIntent();
  return (
    <Suspense fallback={location.key === firstKey ? <GlobalLoader /> : <PageSkeletonLoader />}>
      {/* No key on Routes: the Layout (header/footer) stays mounted between tabs. */}
      <Routes location={location}>
          <Route element={<Layout />}>
            {/* Old account pages lead home, so saved links still work. */}
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="/register" element={<Navigate to="/" replace />} />
            <Route path="/quen-mat-khau" element={<Navigate to="/" replace />} />

            <Route path="/" element={<Home />} />
            <Route path="/gioi-thieu" element={<About />} />
            <Route path="/giong-cay" element={<Varieties />} />
            <Route path="/benh-cay" element={<Diseases />} />
            <Route path="/tin-moi" element={<News />} />
            <Route path="/tai-lieu" element={<Documents />} />
            <Route path="/huong-dan" element={<Guide />} />
            <Route path="/lien-he" element={<Contact />} />
            <Route path="/dieu-khoan-su-dung" element={<TermsOfUse />} />
            <Route path="/chinh-sach-bao-mat" element={<PrivacyPolicy />} />
            <Route path="/cai-dat-cookie" element={<CookieSettings />} />
            <Route path="/tra-cuu-gen" element={<GeneLookup />} />
            <Route path="/tro-chuyen-ai" element={<ChatAI />} />
            <Route path="/thiet-ke-moi" element={<PrimerDesign />} />
            <Route path="/blast" element={<Blast />} />
            <Route path="*" element={<NotFound />} />
          </Route>
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <RouteMeta />
      <ToastProvider>
        <ErrorBoundary>
          <AnimatedRoutes />
        </ErrorBoundary>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
