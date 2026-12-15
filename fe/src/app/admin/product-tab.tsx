import { useState, useEffect, useCallback } from "react";
import { Plus, Package, Edit, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast-provider";
import { safeFetchJson } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface Product {
  id: string;
  item_type: "PRODUCT" | "GROCERY" | "VOUCHER";
  name: string;
  description: string;
  price_idr: number;
  max_point_discount: number;
  stock: number;
  is_active: boolean;
}

export default function ProductTab({ token }: { token: string }) {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  
  // Form State
  const [form, setForm] = useState({
    name: "",
    description: "",
    price_idr: "",
    max_point_discount: "",
    stock: "",
    image_url: "",
    item_type: "PRODUCT" as "PRODUCT" | "GROCERY" | "VOUCHER",
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/products?limit=50`);
      const data = await safeFetchJson(res);
      if (data.success) {
        setProducts(data.data.products);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/products`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: form.name,
          description: form.description,
          price_idr: parseInt(form.price_idr),
          max_point_discount: parseInt(form.max_point_discount) || 0,
          stock: parseInt(form.stock) || 0,
          image_url: form.image_url || undefined,
          item_type: form.item_type,
        })
      });
      const data = await safeFetchJson(res);
      if (data.success) {
        setShowForm(false);
        setForm({ name: "", description: "", price_idr: "", max_point_discount: "", stock: "", image_url: "", item_type: "PRODUCT" });
        toast.success("Produk Ditambahkan!", "Produk baru berhasil disimpan ke katalog Eco-Commerce.");
        fetchProducts();
      } else {
        toast.error("Gagal Menambahkan Produk", data.message || "Periksa kembali input produk.");
      }
    } catch (err) {
      toast.error("Terjadi Kesalahan", "Gagal menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`${API_URL}/api/products/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ is_active: !currentStatus })
      });
      if (res.ok) {
        toast.info(
          !currentStatus ? "Produk Diaktifkan" : "Produk Dinonaktifkan",
          "Status visibilitas produk di katalog telah diperbarui."
        );
        fetchProducts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      
      <div className="flex justify-between items-center bg-card text-card-foreground rounded-2xl border border-border p-6 shadow-sm">
        <div>
          <h2 className="text-xl font-bold font-heading flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" /> Kelola Produk (EcoCommerce)
          </h2>
          <p className="text-sm text-muted-foreground mt-1">Tambahkan reward atau barang ramah lingkungan.</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)} className="gap-2 font-bold">
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Batal" : "Tambah Produk"}
        </Button>
      </div>

      {showForm && (
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nama Produk</Label>
                <Input required value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Tumbler Eco..." />
              </div>
              <div className="space-y-2">
                <Label>Stok</Label>
                <Input required type="number" value={form.stock} onChange={e => setForm({...form, stock: e.target.value})} placeholder="50" />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Deskripsi</Label>
              <Input required value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Penjelasan singkat..." />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Jenis Item</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={form.item_type}
                  onChange={e => setForm({ ...form, item_type: e.target.value as typeof form.item_type })}
                >
                  <option value="PRODUCT">Produk Eco-Friendly</option>
                  <option value="GROCERY">Kebutuhan Harian</option>
                  <option value="VOUCHER">Voucher Simulasi</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>Harga (Rp)</Label>
                <Input required type="number" value={form.price_idr} onChange={e => setForm({...form, price_idr: e.target.value})} placeholder="15000" />
              </div>
              <div className="space-y-2">
                <Label>Max Diskon Poin</Label>
                <Input required type="number" value={form.max_point_discount} onChange={e => setForm({...form, max_point_discount: e.target.value})} placeholder="50" />
              </div>
            </div>

            <div className="space-y-2">
              <Label>URL Gambar (Opsional)</Label>
              <Input value={form.image_url} onChange={e => setForm({...form, image_url: e.target.value})} placeholder="https://..." />
            </div>

            <Button type="submit" disabled={submitting} className="w-full font-bold">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Simpan Produk"}
            </Button>
          </form>
        </div>
      )}

      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase font-bold tracking-wider bg-muted/70 border-b border-border">
                <tr>
                  <th className="px-6 py-4 font-bold">Produk</th>
                  <th className="px-6 py-4 font-bold">Harga</th>
                  <th className="px-6 py-4 font-bold">Stok</th>
                  <th className="px-6 py-4 font-bold">Status</th>
                  <th className="px-6 py-4 font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Belum ada produk.</td>
                  </tr>
                ) : (
                  products.map(p => (
                    <tr key={p.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-foreground">{p.name}</p>
                        <p className="text-xs font-semibold text-primary">
                          {p.item_type === "VOUCHER" ? "Voucher simulasi" : p.item_type === "GROCERY" ? "Kebutuhan harian" : "Produk Eco-Friendly"}
                        </p>
                        <p className="text-xs text-muted-foreground truncate max-w-[200px]">{p.description}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-foreground">Rp {p.price_idr.toLocaleString()}</p>
                        <p className="text-xs text-primary font-semibold">Max diskon: {p.max_point_discount} Poin</p>
                      </td>
                      <td className="px-6 py-4 font-bold text-foreground">{p.stock}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${p.is_active ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' : 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/20'}`}>
                          {p.is_active ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => handleToggleActive(p.id, p.is_active)}
                          className="font-bold"
                        >
                          {p.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
