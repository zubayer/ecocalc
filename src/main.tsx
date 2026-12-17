import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";
import { SettingsProvider } from "./lib/settings";
import Layout from "./components/Layout";
import Home from "./pages/Home";

const Library = lazy(() => import("./pages/Library").then((m) => ({ default: m.Library })));
const CalculatorPage = lazy(() => import("./pages/Library").then((m) => ({ default: m.CalculatorPage })));
const CashFlowStudio = lazy(() => import("./pages/CashFlowStudio"));
const Solver = lazy(() => import("./pages/Solver"));
const Compare = lazy(() => import("./pages/Compare"));
const FactorLab = lazy(() => import("./pages/FactorLab"));
const TaxStudio = lazy(() => import("./pages/TaxStudio"));
const RiskLab = lazy(() => import("./pages/RiskLab"));
const Academy = lazy(() => import("./pages/Academy").then((m) => ({ default: m.Academy })));
const ConceptPage = lazy(() => import("./pages/Academy").then((m) => ({ default: m.ConceptPage })));
const ComparisonPage = lazy(() => import("./pages/Academy").then((m) => ({ default: m.ComparisonPage })));
const Practice = lazy(() => import("./pages/Practice"));
const Cases = lazy(() => import("./pages/Cases").then((m) => ({ default: m.Cases })));
const CasePage = lazy(() => import("./pages/Cases").then((m) => ({ default: m.CasePage })));
const Projects = lazy(() => import("./pages/Projects"));
const ExportCenter = lazy(() => import("./pages/ExportCenter"));

function NotFound() { return <div className="p-6"><h1 className="text-xl font-semibold">Page not found</h1><p className="text-soft">Use the navigation or search.</p></div>; }

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      <BrowserRouter>
        <Suspense fallback={<div className="p-6 text-soft">Loading…</div>}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="solver" element={<Solver />} />
              <Route path="calculators" element={<Library />} />
              <Route path="calculators/:id" element={<CalculatorPage />} />
              <Route path="cashflow" element={<CashFlowStudio />} />
              <Route path="compare" element={<Compare />} />
              <Route path="factors" element={<FactorLab />} />
              <Route path="tax" element={<TaxStudio />} />
              <Route path="risk" element={<RiskLab />} />
              <Route path="academy" element={<Academy />} />
              <Route path="academy/compare/:slug" element={<ComparisonPage />} />
              <Route path="academy/:slug" element={<ConceptPage />} />
              <Route path="practice" element={<Practice />} />
              <Route path="cases" element={<Cases />} />
              <Route path="cases/:id" element={<CasePage />} />
              <Route path="projects" element={<Projects />} />
              <Route path="export" element={<ExportCenter />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </SettingsProvider>
  </StrictMode>,
);
