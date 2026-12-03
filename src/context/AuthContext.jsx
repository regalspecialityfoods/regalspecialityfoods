import React, { createContext, useContext, useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";

const AuthContext = createContext();

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const syncUserProfile = async (authUser, extra = {}) => {
        if (!authUser) {
            setProfile(null);
            return null;
        }
        const { data: existing } = await supabase
            .from("users")
            .select("*")
            .eq("id", authUser.id)
            .maybeSingle();

        if (existing) {
            setProfile(existing);
            return existing;
        }

        const role =
            extra.role ||
            authUser.user_metadata?.role ||
            (authUser.email?.toLowerCase() === "admin@regalspecialtyfoods.com"
                ? "super_admin"
                : "customer");

        const newProfile = {
            id: authUser.id,
            email: authUser.email,
            name: extra.name || authUser.user_metadata?.name || "",
            phone: extra.phone || authUser.user_metadata?.phone || "",
            role,
        };

        const { data: inserted, error } = await supabase
            .from("users")
            .upsert(newProfile, { onConflict: "id" })
            .select()
            .single();

        if (!error && inserted) {
            setProfile(inserted);
            return inserted;
        }
        return null;
    };

    useEffect(() => {
        let mounted = true;

        supabase.auth.getSession().then(({ data: { session } }) => {
            if (!mounted) return;
            const authUser = session?.user ?? null;
            setUser(authUser);
            syncUserProfile(authUser).finally(() => {
                if (mounted) setLoading(false);
            });
        });

        const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
            const authUser = session?.user ?? null;
            setUser(authUser);
            syncUserProfile(authUser);
        });

        return () => {
            mounted = false;
            listener?.subscription?.unsubscribe();
        };
    }, []);

    const signIn = async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await syncUserProfile(data.user);
        return data.user;
    };

    const signUp = async ({ name, email, phone, password }) => {
        const role =
            email?.trim().toLowerCase() === "admin@regalspecialtyfoods.com"
                ? "super_admin"
                : "customer";

        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { name, phone, role },
            },
        });
        if (error) {
            if (error.message?.toLowerCase().includes("already registered")) {
                return await signIn(email, password);
            }
            throw error;
        }
        if (data.user) {
            await syncUserProfile(data.user, { name, phone, role });
        }
        return data.user;
    };

    const signOut = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
    };

    return (
        <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, signOut }}>
            {children}
        </AuthContext.Provider>
    );
};
