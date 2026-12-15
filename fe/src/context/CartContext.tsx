"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { ECO_POINT_VALUE_IDR, isDigitalVoucherItem, pointsRequiredForIdr, pointsToIdr } from "@/lib/eco-points";

type CartProduct = {
  id: string;
  name: string;
  price_idr: number;
  max_point_discount: number;
  image_url: string | null;
  item_type?: string;
};

export type CartItem = {
  id: string; // Cart item unique ID
  product_id: string;
  name: string;
  price_idr: number;
  max_point_discount: number;
  image_url: string | null;
  item_type: string;
  quantity: number;
  points_used: number;
  redeem_full: boolean;
};

type CartContextType = {
  items: CartItem[];
  addToCart: (product: CartProduct, quantity: number, points_used: number, redeem_full?: boolean) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  updatePoints: (id: string, points_used: number) => void;
  setItemRedeemFull: (id: string, redeem_full: boolean) => void;
  clearCart: () => void;
  totalItems: number;
  totalPrice: number;
  totalPointsUsed: number;
  totalPointsDiscountIdr: number;
  totalFinalPrice: number;
  isCartOpen: boolean;
  setIsCartOpen: (isOpen: boolean) => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  // Load from local storage on mount
  useEffect(() => {
    setIsMounted(true);
    const saved = localStorage.getItem("ecohub_cart_v2");
    if (saved) {
      try {
        setItems(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse cart data", e);
      }
    }
  }, []);

  // Save to local storage on change
  useEffect(() => {
    if (isMounted) {
      localStorage.setItem("ecohub_cart_v2", JSON.stringify(items));
    }
  }, [items, isMounted]);

  const getEffectiveMaxPoints = (
    item: { price_idr: number; max_point_discount: number },
    qty: number,
  ) => {
    const subtotalPts = Math.floor((item.price_idr * qty) / ECO_POINT_VALUE_IDR);
    const cap = (item.max_point_discount || 0) > 0 ? item.max_point_discount * qty : subtotalPts;
    return Math.min(cap, subtotalPts);
  };

  const addToCart = (product: CartProduct, quantity: number, points_used: number, redeem_full = false) => {
    const shouldRedeemFull = redeem_full;
    const isDigital = isDigitalVoucherItem(product);
    const normalizedType = isDigital ? "VOUCHER" : (product.item_type || "PRODUCT");
    setItems((prev) => {
      // Check if product already in cart
      const existing = prev.find((item) => item.product_id === product.id);
      if (existing) {
        const nextQty = isDigital ? 1 : existing.quantity + quantity;
        const nextFull = existing.redeem_full || shouldRedeemFull;
        return prev.map((item) =>
          item.product_id === product.id
            ? {
                ...item,
                item_type: normalizedType,
                quantity: nextQty,
                redeem_full: nextFull,
                points_used: nextFull
                  ? pointsRequiredForIdr(product.price_idr * nextQty)
                  : Math.min(item.points_used + points_used, getEffectiveMaxPoints(product, nextQty)),
              }
            : item
        );
      }

      const actualQuantity = isDigital ? 1 : quantity;
      // Add new item
      return [
        ...prev,
        {
          id: Math.random().toString(36).substring(7),
          product_id: product.id,
          name: product.name,
          price_idr: product.price_idr,
          max_point_discount: product.max_point_discount,
          image_url: product.image_url,
          item_type: normalizedType,
          quantity: actualQuantity,
          points_used: shouldRedeemFull
            ? pointsRequiredForIdr(product.price_idr * actualQuantity)
            : Math.min(points_used, getEffectiveMaxPoints(product, actualQuantity)),
          redeem_full: shouldRedeemFull,
        },
      ];
    });
    setIsCartOpen(true);
  };

  const removeFromCart = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateQuantity = (id: string, quantity: number) => {
    if (quantity < 1) return;
    setItems((prev) => prev.map((item) => {
      if (item.id !== id) return item;
      const updatedQuantity = isDigitalVoucherItem(item) ? 1 : quantity;
      return {
        ...item,
        quantity: updatedQuantity,
        points_used: item.redeem_full
          ? pointsRequiredForIdr(item.price_idr * updatedQuantity)
          : Math.min(item.points_used, getEffectiveMaxPoints(item, updatedQuantity)),
      };
    }));
  };

  const updatePoints = (id: string, points_used: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id
        ? {
            ...item,
            redeem_full: false,
            points_used: Math.max(0, Math.min(points_used, getEffectiveMaxPoints(item, item.quantity))),
          }
        : item))
    );
  };

  const setItemRedeemFull = (id: string, redeem_full: boolean) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const subtotal = item.price_idr * item.quantity;
        return {
          ...item,
          redeem_full,
          points_used: redeem_full
            ? pointsRequiredForIdr(subtotal)
            : Math.min(item.points_used, getEffectiveMaxPoints(item, item.quantity)),
        };
      })
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);
  const totalPrice = items.reduce((acc, item) => acc + item.price_idr * item.quantity, 0);
  const totalPointsUsed = items.reduce((acc, item) => acc + item.points_used, 0);
  const totalPointsDiscountIdr = items.reduce((acc, item) => {
    const itemSubtotal = item.price_idr * item.quantity;
    return acc + (item.redeem_full
      ? itemSubtotal
      : Math.min(itemSubtotal, pointsToIdr(item.points_used)));
  }, 0);
  const totalFinalPrice = items.reduce((acc, item) => {
    const itemSubtotal = item.price_idr * item.quantity;
    const discount = item.redeem_full
      ? itemSubtotal
      : Math.min(itemSubtotal, pointsToIdr(item.points_used));
    return acc + (itemSubtotal - discount);
  }, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        removeFromCart,
        updateQuantity,
        updatePoints,
        setItemRedeemFull,
        clearCart,
        totalItems,
        totalPrice,
        totalPointsUsed,
        totalPointsDiscountIdr,
        totalFinalPrice,
        isCartOpen,
        setIsCartOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
