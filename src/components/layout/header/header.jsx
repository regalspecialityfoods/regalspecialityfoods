import CustomContainer from "@/components/ui/custom_container/custom_container";
import React, { useState } from "react";
import { useRouter } from "next/router";
import styles from "./header.module.scss";
import Link from "next/link";
import { Image, Dropdown } from "react-bootstrap";
import { UserRound, LayoutDashboard, Package, MapPin, User, LogOut } from "lucide-react";

import { Facebook, Instagram, List, TwitterX, X } from "react-bootstrap-icons";
import { PAGES, SOCIAL_MEDIA } from "@/constants/constants";
import SocialMedia from "@/components/ui/social_media/social_media";
import HeaderDrawer from "./header_drawer/header_drawer";
import BottomHeader from "./BottomHeader/BottomHeader";
import { useAuth } from "@/context/AuthContext";

const Header = () => {
  const router = useRouter();
  const [showDrawer, setShowDrawer] = useState(false);
  const { user, profile, signOut } = useAuth();
  const userInitial = (profile?.name || user?.email || "U").trim().charAt(0).toUpperCase();

  const handleLogout = async () => {
    await signOut();
    router.push("/");
  };

  return (
    <>
      <header className={styles.Header}>
        <CustomContainer>
          <div className={styles.container}>
            <div className={styles.logo}>
              <Link href={"/"}>
                <Image src="/logo/logo_full_w.png" alt="logo" width={120} />
              </Link>
            </div>
            <nav className={styles.navLg}>
              <ul>
                {PAGES.map((page) => {
                  if (!page.hidden) {
                    return (
                      <li key={page.id} className={`${styles.navItem} ${(page.href === "/" ? router.pathname === "/" : router.pathname.startsWith(page.href)) ? styles.active : ""}`}>
                        <Link href={page.href}>{page.name}</Link>
                      </li>
                    );
                  }
                })}
              </ul>
            </nav>

            <div className={`${styles.sm} d-flex align-items-center gap-3`}>
              <SocialMedia />
              {user ? (
                <Dropdown align="end">
                  <Dropdown.Toggle
                    as="button"
                    type="button"
                    bsPrefix="btn"
                    aria-label="Account menu"
                    className="p-0 border-0 text-white d-flex align-items-center justify-content-center"
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      backgroundColor: "#dc2626",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                      fontSize: "13px",
                      fontWeight: 700,
                      lineHeight: 1,
                    }}
                  >
                    {userInitial}
                  </Dropdown.Toggle>
                  <Dropdown.Menu
                    className="border-0 shadow-lg p-2 mt-2"
                    style={{ minWidth: "220px", borderRadius: "12px" }}
                  >
                    <div className="px-3 py-2 border-bottom mb-1">
                      <div className="fw-semibold text-dark small text-truncate">
                        {profile?.name || "Customer"}
                      </div>
                      <div className="text-muted text-truncate" style={{ fontSize: "12px" }}>
                        {user.email}
                      </div>
                    </div>
                    <Dropdown.Item
                      as={Link}
                      href="/account"
                      className="d-flex align-items-center gap-2 rounded-2 py-2 px-3 small"
                    >
                      <LayoutDashboard size={15} />
                      <span>My Account</span>
                    </Dropdown.Item>
                    <Dropdown.Item
                      as={Link}
                      href="/account/orders"
                      className="d-flex align-items-center gap-2 rounded-2 py-2 px-3 small"
                    >
                      <Package size={15} />
                      <span>My Orders</span>
                    </Dropdown.Item>
                    <Dropdown.Item
                      as={Link}
                      href="/account/addresses"
                      className="d-flex align-items-center gap-2 rounded-2 py-2 px-3 small"
                    >
                      <MapPin size={15} />
                      <span>My Addresses</span>
                    </Dropdown.Item>
                    <Dropdown.Item
                      as={Link}
                      href="/account/profile"
                      className="d-flex align-items-center gap-2 rounded-2 py-2 px-3 small"
                    >
                      <User size={15} />
                      <span>My Profile</span>
                    </Dropdown.Item>
                    <Dropdown.Divider className="my-1" />
                    <Dropdown.Item
                      onClick={handleLogout}
                      className="d-flex align-items-center gap-2 rounded-2 py-2 px-3 small text-danger"
                    >
                      <LogOut size={15} />
                      <span>Logout</span>
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown>
              ) : (
                <Link
                  href="/login"
                  aria-label="Login or Sign up"
                  className="text-white d-flex align-items-center justify-content-center"
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    backgroundColor: "#dc2626",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                  }}
                >
                  <UserRound size={15} />
                </Link>
              )}
            </div>

            <div className={styles.menu}>
              <List
                onClick={() => {
                  setShowDrawer(true);
                }}
              />
              <HeaderDrawer show={showDrawer} setShow={setShowDrawer} />
            </div>
          </div>
        </CustomContainer>
      </header>
      {/* <BottomHeader /> */}
    </>
  );
};

export default Header;
