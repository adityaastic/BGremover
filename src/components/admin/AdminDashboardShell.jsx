'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Home,
  ShoppingBag,
  Image as ImageIcon,
  DollarSign,
  Layers,
  Users,
  MessageSquare,
  Star,
  HelpCircle,
  Briefcase,
  BookOpen,
  Settings,
  Shield,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import {
  OverviewPanel,
  OrdersPanel,
  TrialsPanel,
  EnquiriesPanel,
  CustomersPanel,
} from './AdminOperationsPanels';
import {
  PricingManagerPanel,
  ServicesManagerPanel,
  SettingsPanel,
  AdminUsersPanel,
} from './AdminCatalogPanels';
import {
  TestimonialsPanel,
  FaqsPanel,
  CaseStudiesPanel,
  BlogPostsPanel,
} from './AdminContentPanels';
import AdminHomepagePanel from './AdminHomepagePanel';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, perm: 'dashboard:view' },
  { id: 'homepage', label: 'Homepage Editor', icon: Home, perm: 'content:read' },
  { id: 'orders', label: 'Orders', icon: ShoppingBag, perm: 'orders:read' },
  { id: 'trials', label: 'Trial Requests', icon: ImageIcon, perm: 'trials:read' },
  { id: 'enquiries', label: 'Enquiries & Demos', icon: MessageSquare, perm: 'enquiries:read' },
  { id: 'customers', label: 'Customers', icon: Users, perm: 'customers:read' },
  { id: 'pricing', label: 'Pricing & Categories', icon: DollarSign, perm: 'pricing:read' },
  { id: 'services', label: 'Service Pages', icon: Layers, perm: 'services:read' },
  { id: 'testimonials', label: 'Testimonials', icon: Star, perm: 'content:read' },
  { id: 'faqs', label: 'FAQs', icon: HelpCircle, perm: 'content:read' },
  { id: 'case-studies', label: 'Case Studies', icon: Briefcase, perm: 'content:read' },
  { id: 'blog-posts', label: 'Blog Posts', icon: BookOpen, perm: 'content:read' },
  { id: 'settings', label: 'Site Settings & SEO', icon: Settings, perm: 'settings:read' },
  { id: 'admins', label: 'Admin Roles (RBAC)', icon: Shield, perm: 'admins:read' },
];

export default function AdminDashboardShell({ session }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => session.role === 'super_admin' || (session.permissions || []).includes(item.perm)
  );

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-bg text-text-primary flex">
      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-gray-200 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex items-center bg-[#070B14] px-2 py-1 rounded-lg">
              <img src="/images/tsw-logo.png" alt="TSW Auto AI" className="h-6 w-auto object-contain" />
            </span>
            <div className="leading-tight">
              <p className="font-display font-bold text-sm text-text-primary">TSW AUTO AI</p>
              <p className="text-[10px] font-mono text-accent uppercase">{session.role}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-text-secondary"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`admin-tab-${item.id}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-accent/15 text-accent border border-accent/30'
                    : 'text-text-secondary hover:bg-bg-card hover:text-text-primary border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-400/12 space-y-2">
          <div className="px-2 pb-1">
            <p className="text-xs font-semibold text-text-primary truncate">{session.name}</p>
            <p className="text-[11px] font-mono text-text-muted truncate">{session.email}</p>
          </div>
          <Link
            href="/"
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-bg-card border border-slate-400/15 text-xs text-text-secondary hover:text-accent"
          >
            <ExternalLink className="w-3.5 h-3.5" /> View Live Site
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-coral/10 border border-coral/30 text-xs text-coral hover:bg-coral hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-gray-200 bg-white/95 backdrop-blur px-6 flex items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="text-text-primary p-1.5 rounded-lg border border-slate-400/20"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display font-bold text-sm">TSW Auto AI Admin</span>
          <span className="text-[10px] font-mono text-accent uppercase">{session.role}</span>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {activeTab === 'overview' ? <OverviewPanel /> : null}
          {activeTab === 'homepage' ? <AdminHomepagePanel /> : null}
          {activeTab === 'orders' ? <OrdersPanel /> : null}
          {activeTab === 'trials' ? <TrialsPanel /> : null}
          {activeTab === 'enquiries' ? <EnquiriesPanel /> : null}
          {activeTab === 'customers' ? <CustomersPanel /> : null}
          {activeTab === 'pricing' ? <PricingManagerPanel /> : null}
          {activeTab === 'services' ? <ServicesManagerPanel /> : null}
          {activeTab === 'testimonials' ? <TestimonialsPanel /> : null}
          {activeTab === 'faqs' ? <FaqsPanel /> : null}
          {activeTab === 'case-studies' ? <CaseStudiesPanel /> : null}
          {activeTab === 'blog-posts' ? <BlogPostsPanel /> : null}
          {activeTab === 'settings' ? <SettingsPanel /> : null}
          {activeTab === 'admins' ? <AdminUsersPanel /> : null}
        </main>
      </div>
    </div>
  );
}
