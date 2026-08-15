import type { Metadata } from "next";
import AdminApp from "../components/AdminApp";

export const metadata: Metadata = {
  title: "角色管理 · 灵境后台",
  description: "灵境试用版角色管理后台。",
};

export default function AdminPage() {
  return <AdminApp />;
}
