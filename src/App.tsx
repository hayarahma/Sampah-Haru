import { BrowserRouter, Route, Routes } from "react-router-dom";
import { CustomerLayout } from "./components/CustomerLayout";
import { OwnerLayout } from "./components/OwnerLayout";
import { WelcomePage } from "./pages/WelcomePage";
import { OwnerLoginPage } from "./pages/OwnerLoginPage";
import { OwnerRegisterPage } from "./pages/OwnerRegisterPage";
import { OwnerPendingApprovalPage } from "./pages/OwnerPendingApprovalPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { HomePage } from "./pages/customer/HomePage";
import { ProductDetailPage } from "./pages/customer/ProductDetailPage";
import { CartPage } from "./pages/customer/CartPage";
import { CheckoutPage } from "./pages/customer/CheckoutPage";
import { OrderPage } from "./pages/customer/OrderPage";
import { OrderStatusPage } from "./pages/customer/OrderStatusPage";
import { ProfilePage } from "./pages/customer/ProfilePage";
import { DashboardPage } from "./pages/owner/DashboardPage";
import { TransactionsPage } from "./pages/owner/TransactionsPage";
import { TransactionDetailPage } from "./pages/owner/TransactionDetailPage";
import { ProductsPage } from "./pages/owner/ProductsPage";
import { RecipesPage } from "./pages/owner/RecipesPage";
import { StockPage } from "./pages/owner/StockPage";
import { StockAlertPage } from "./pages/owner/StockAlertPage";
import { StockHistoryPage } from "./pages/owner/StockHistoryPage";
import { AnalysisPage } from "./pages/owner/AnalysisPage";
import { AnalysisDetailPage } from "./pages/owner/AnalysisDetailPage";
import { PurchaseOrdersPage } from "./pages/owner/PurchaseOrdersPage";
import { ReportsPage } from "./pages/owner/ReportsPage";
import { SettingsPage } from "./pages/owner/SettingsPage";
import { InteractiveStatesPage } from "./pages/owner/InteractiveStatesPage";
import { MenuCustomizationPage } from "./pages/owner/MenuCustomizationPage";
import { FlexibleSettingsPage } from "./pages/owner/FlexibleSettingsPage";
import { OwnerAccountsPage } from "./pages/owner/OwnerAccountsPage";



function OwnerDemoWrapper() {
  return (
    <Routes>
      <Route element={<OwnerLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="transaction/:id" element={<TransactionDetailPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="recipes" element={<RecipesPage />} />
        <Route path="stock" element={<StockPage />} />
        <Route path="stock-alert" element={<StockAlertPage />} />
        <Route path="stock-history" element={<StockHistoryPage />} />
        <Route path="analysis" element={<AnalysisPage />} />
        <Route path="analysis-detail" element={<AnalysisDetailPage />} />
        <Route path="purchase-orders" element={<PurchaseOrdersPage />} />
        <Route path="restock-reseller" element={<PurchaseOrdersPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="states" element={<InteractiveStatesPage />} />
        <Route path="menu-customization" element={<MenuCustomizationPage />} />
        <Route path="flexible-settings" element={<FlexibleSettingsPage />} />
        <Route path="accounts" element={<OwnerAccountsPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/owner/login" element={<OwnerLoginPage />} />
        <Route path="/owner/register" element={<OwnerRegisterPage />} />
        <Route path="/owner/pending-approval" element={<OwnerPendingApprovalPage />} />
        <Route path="/owner-demo/*" element={<OwnerDemoWrapper />} />

        <Route path="/" element={<CustomerLayout />}>
          <Route index element={<HomePage />} />
          <Route path="products/:id" element={<ProductDetailPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="pesanan" element={<OrderPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="status" element={<OrderStatusPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="/owner" element={<OwnerLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="transaction/:id" element={<TransactionDetailPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="recipes" element={<RecipesPage />} />
          <Route path="stock" element={<StockPage />} />
          <Route path="stock-alert" element={<StockAlertPage />} />
          <Route path="stock-history" element={<StockHistoryPage />} />
          <Route path="analysis" element={<AnalysisPage />} />
          <Route path="analysis-detail" element={<AnalysisDetailPage />} />
          <Route path="purchase-orders" element={<PurchaseOrdersPage />} />
          <Route path="restock-reseller" element={<PurchaseOrdersPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="states" element={<InteractiveStatesPage />} />
          <Route path="menu-customization" element={<MenuCustomizationPage />} />
          <Route path="flexible-settings" element={<FlexibleSettingsPage />} />
          <Route path="accounts" element={<OwnerAccountsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
