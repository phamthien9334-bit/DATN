import React, { useState, lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import Layout from "./components/layout";
import ScrollToTop from "./components/common/ScrollToTop";
import GlobalLoader from "./components/common/GlobalLoader";
import ErrorBoundary from "./components/common/ErrorBoundary";
import PageSkeletonLoader from "./components/common/PageSkeletonLoader";

import { AuthProvider } from "./providers/AuthProvider";
import ProtectedRoute from "./components/common/ProtectedRoute";

// Lazy-loaded Page Chunks
const Home = lazy(() => import("./pages/home"));
const GeneLookup = lazy(() => import("./pages/gene-lookup"));
const About = lazy(() => import("./pages/about"));
const Varieties = lazy(() => import("./pages/varieties"));
const Diseases = lazy(() => import("./pages/diseases"));
const Contact = lazy(() => import("./pages/contact"));
const TermsOfUse = lazy(() => import("./pages/terms-of-use"));
const PrivacyPolicy = lazy(() => import("./pages/privacy-policy"));
const CookieSettings = lazy(() => import("./pages/cookie-settings"));
const PrimerDesign = lazy(() => import("./pages/primer-design"));
const Blast = lazy(() => import("./pages/blast"));
const ChatAI = lazy(() => import("./pages/chat-ai"));
const Login = lazy(() => import("./pages/auth/Login"));
const Register = lazy(() => import("./pages/auth/Register"));
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const Guide = lazy(() => import("./pages/guide"));
const News = lazy(() => import("./pages/news"));
const NotFound = lazy(() => import("./pages/not-found"));

function AnimatedRoutes() {
  const location = useLocation();
  const [firstKey] = useState(location.key);
  return (
    <Suspense fallback={location.key === firstKey ? <GlobalLoader /> : <PageSkeletonLoader />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route element={<Layout />}>
            {/* Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/quen-mat-khau" element={<ForgotPassword />} />

            {/* Protected Advanced Feature Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<Home />} />
              <Route path="/gioi-thieu" element={<About />} />
              <Route path="/giong-cay" element={<Varieties />} />
              <Route path="/benh-cay" element={<Diseases />} />
              <Route path="/tin-moi" element={<News />} />
              <Route path="/huong-dan" element={<Guide />} />
              <Route path="/lien-he" element={<Contact />} />
              <Route path="/dieu-khoan-su-dung" element={<TermsOfUse />} />
              <Route path="/chinh-sach-bao-mat" element={<PrivacyPolicy />} />
              <Route path="/cai-dat-cookie" element={<CookieSettings />} />
              <Route path="/tra-cuu-gen" element={<GeneLookup />} />
              <Route path="/tro-chuyen-ai" element={<ChatAI />} />
              <Route path="/thiet-ke-moi" element={<PrimerDesign />} />
              <Route path="/blast" element={<Blast />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <ErrorBoundary>
          <AnimatedRoutes />
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
