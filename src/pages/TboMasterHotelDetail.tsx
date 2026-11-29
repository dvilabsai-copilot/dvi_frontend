import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { format, isValid, parseISO } from "date-fns";
import { SharedDatePicker } from "@/components/SharedDatePicker";
import { resolveUploadUrl } from "@/lib/api";
import { deleteTboMasterGalleryImage, getTboMasterHotel, previewTboMasterPrice, setTboMasterGalleryPrimary, TboMasterHotel, TboMasterReview, type TboPricePreviewResult, updateTboMasterHotel, uploadTboMasterGallery, uploadTboMasterRoomGallery } from "@/services/tboMasterHotels";
import { listHotelCategories, HotelCategoryOption } from "@/services/hotels";

type EditorState = {
  name: string; address: string; city: string; cityId: string; rating: number; categoryId: number; isHouseboat: boolean; imageUrl: string;
  hotelEmail: string; hotelMobile: string;
  description: string; checkInTime: string; checkOutTime: string; facilities: string;
  amenities: string; latitude: string; longitude: string; status: number;
};

const parseYmd = (value: string) => {
  if (!value) return undefined;
  const parsed = parseISO(value);
  return isValid(parsed) ? parsed : undefined;
};
const formatYmd = (date: Date) => format(date, "yyyy-MM-dd");
const DEFAULT_CHILD_AGE = 6;
const MAX_CHILD_AGE = 11;
const MAX_CHILDREN_PER_ROOM = 4;

const editorFromHotel = (hotel: TboMasterHotel): EditorState => ({
  name: hotel.name || "", address: hotel.address || "", city: hotel.city || "", cityId: hotel.cityId == null ? "" : String(hotel.cityId),
  rating: Number(hotel.rating || 0), categoryId: Number(hotel.categoryId || 0), isHouseboat: hotel.isHouseboat === true, imageUrl: hotel.imageUrl || "",
  hotelEmail: hotel.hotelEmail || "", hotelMobile: hotel.hotelMobile || "",
  description: hotel.description || "", checkInTime: hotel.checkInTime || "",
  checkOutTime: hotel.checkOutTime || "", facilities: (hotel.facilities || []).join(", "),
  amenities: (hotel.amenities || []).join(", "), latitude: hotel.latitude == null ? "" : String(hotel.latitude),
  longitude: hotel.longitude == null ? "" : String(hotel.longitude), status: Number(hotel.status) === 1 ? 1 : 0,
});
const splitList = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);

export default function TboMasterHotelDetail() {
  const { code = "" } = useParams();
  const location = useLocation();
  const [hotel, setHotel] = useState<TboMasterHotel | null>(null); const [form, setForm] = useState<EditorState | null>(null);
  const [reviews, setReviews] = useState<TboMasterReview[]>([]); const [categories, setCategories] = useState<HotelCategoryOption[]>([]); const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState("");
  const [galleryBusy, setGalleryBusy] = useState(false); const [roomRefCode, setRoomRefCode] = useState(""); const [roomTitle, setRoomTitle] = useState("");
  const [priceForm, setPriceForm] = useState({
    checkIn: "",
    checkOut: "",
    rooms: 1,
    adults: 2,
    childAges: [] as Array<number | "">,
    mealPlanCode: "",
  });
  const [priceLoading, setPriceLoading] = useState(false);
  const [latestPriceResult, setPriceResult] = useState<TboPricePreviewResult | null>(null);
  const priceResult = latestPriceResult?.hotelCode === code ? latestPriceResult : null;

  useEffect(() => {
    void getTboMasterHotel(code).then((value) => { setHotel(value); setForm(editorFromHotel(value)); setReviews(value.reviews || []); }).catch((err) => setMessage(err?.message || "Unable to load hotel")).finally(() => setLoading(false));
    void listHotelCategories().then(setCategories).catch(() => setCategories([]));
  }, [code]);
  if (loading) return <div className="p-8">Loading VSR master hotel…</div>;
  if (!hotel || !form) return <div className="p-8 text-red-700">{message || "Hotel not found"}</div>;
  const setField = <K extends keyof EditorState>(field: K, value: EditorState[K]) => setForm((current) => current ? { ...current, [field]: value } : current);
  const save = async (event: FormEvent) => { event.preventDefault(); const cityIdText = form.cityId.trim(); if (cityIdText && !/^\d+$/.test(cityIdText)) { setMessage("DVI City ID must be a positive integer or blank."); return; } setSaving(true); setMessage(""); try { const updated = await updateTboMasterHotel(code, { name: form.name, address: form.address, city: form.city, cityId: cityIdText ? Number(cityIdText) : null, rating: form.rating, categoryId: form.categoryId, ...(form.isHouseboat !== (hotel?.isHouseboat === true) ? { isHouseboat: form.isHouseboat } : {}), imageUrl: form.imageUrl, hotelEmail: form.hotelEmail.trim() || null, hotelMobile: form.hotelMobile.trim() || null, description: form.description, checkInTime: form.checkInTime, checkOutTime: form.checkOutTime, facilities: splitList(form.facilities), amenities: splitList(form.amenities), latitude: form.latitude, longitude: form.longitude, status: form.status, reviews }); setHotel(updated); setForm(editorFromHotel(updated)); setReviews(updated.reviews || []); setMessage("All VSR master details saved."); } catch (err: any) { setMessage(err?.message || "Unable to save"); } finally { setSaving(false); } };
  const runPricePreview = async (event: FormEvent) => {
    event.preventDefault();
    setPriceLoading(true);
    setPriceResult(null);
    try {
      const { childAges, ...criteria } = priceForm;
      setPriceResult(await previewTboMasterPrice(code, {
        ...criteria,
        children: childAges.length,
        childAges: childAges.map(Number),
      }));
    } catch (err) {
      setPriceResult({ status: "ERROR", hotelCode: code, message: err instanceof Error ? err.message : "Unable to load live price" });
    } finally {
      setPriceLoading(false);
    }
  };
  const changeChildCount = (count: number) => {
    if (!Number.isInteger(count) || count < 0 || count > MAX_CHILDREN_PER_ROOM) return;
    setPriceForm((current) => ({
      ...current,
      childAges: Array.from({ length: count }, (_, index) => current.childAges[index] ?? DEFAULT_CHILD_AGE),
    }));
  };
  const changeChildAge = (index: number, value: string) => {
    setPriceForm((current) => ({
      ...current,
      childAges: current.childAges.map((age, childIndex) => childIndex === index ? (value === "" ? "" : Number(value)) : age),
    }));
  };
  const setGallery = (images: any[]) => setHotel((current) => current ? { ...current, images, primaryImageUrl: images.find((image) => image.isPrimary)?.url || images[0]?.url || null } : current);
  const uploadMainImages = async (event: ChangeEvent<HTMLInputElement>) => { const files = Array.from(event.target.files || []); event.target.value = ""; if (!files.length) return; setGalleryBusy(true); try { setGallery(await uploadTboMasterGallery(code, files)); setMessage("VSR hotel gallery uploaded."); } catch (err: any) { setMessage(err?.message || "Unable to upload hotel gallery"); } finally { setGalleryBusy(false); } };
  const uploadRoomImages = async (event: ChangeEvent<HTMLInputElement>) => { const files = Array.from(event.target.files || []); event.target.value = ""; if (!files.length || !roomRefCode.trim()) { setMessage("Enter a room reference before uploading room images."); return; } setGalleryBusy(true); try { const roomGallery = await uploadTboMasterRoomGallery(code, roomRefCode.trim(), roomTitle.trim() || roomRefCode.trim(), files); setHotel((current) => current ? { ...current, roomGallery } : current); setMessage("VSR room gallery uploaded."); } catch (err: any) { setMessage(err?.message || "Unable to upload room gallery"); } finally { setGalleryBusy(false); } };
  const makePrimary = async (imageId: number) => { setGalleryBusy(true); try { setGallery(await setTboMasterGalleryPrimary(code, imageId)); } catch (err: any) { setMessage(err?.message || "Unable to set primary image"); } finally { setGalleryBusy(false); } };
  const removeImage = async (imageId: number) => { setGalleryBusy(true); try { setGallery(await deleteTboMasterGalleryImage(code, imageId)); } catch (err: any) { setMessage(err?.message || "Unable to remove image"); } finally { setGalleryBusy(false); } };
  const inputClass = "mt-1 w-full rounded border p-2";
  return <div className="min-h-screen bg-white p-6 md:p-8"><div className="mb-6 flex items-center justify-between gap-4"><div>
    <Link
  className="text-sm text-violet-700"
  to={`/hotels/tbo-master${location.search}`}
>
  ← VSR Master Hotels
</Link>
  <h1 className="mt-2 text-2xl font-semibold text-slate-800">{hotel.name}</h1><p className="font-mono text-xs text-slate-500">{hotel.hotelCode} · {hotel.cityCode}</p></div><div className="rounded-md border px-3 py-2 text-sm">Priority: <strong>{hotel.isPriority ? "Yes" : "No"}</strong></div></div>
    {message && <div className="mb-4 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">{message}</div>}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(360px,1fr)]"><form onSubmit={save} className="space-y-5 rounded-lg border p-5"><h2 className="text-lg font-semibold">Master content</h2><p className="text-xs text-slate-500">VSR code and city code are source identifiers and remain read-only.</p><div className="grid gap-3 md:grid-cols-2">
      <label className="text-sm font-medium md:col-span-2">Hotel name<input className={inputClass} value={form.name} onChange={(e) => setField("name", e.target.value)} /></label><label className="text-sm font-medium">VSR hotel code<input className={`${inputClass} bg-slate-100`} value={hotel.hotelCode} readOnly /></label><label className="text-sm font-medium">VSR city code<input className={`${inputClass} bg-slate-100`} value={hotel.cityCode} readOnly /></label><label className="text-sm font-medium">City ID (dvi_cities)<input className={inputClass} inputMode="numeric" value={form.cityId} onChange={(e) => setField("cityId", e.target.value)} placeholder="Enter DVI city ID" /><span className="mt-1 block text-xs font-normal text-slate-500">Create the city in Locations → Cities first, then enter its ID here. Leave blank to use the legacy TBO mapping.</span></label><label className="text-sm font-medium">City<input className={inputClass} value={form.city} onChange={(e) => setField("city", e.target.value)} /></label><label className="text-sm font-medium">Star rating<input className={inputClass} type="number" min={0} max={5} value={form.rating} onChange={(e) => setField("rating", Number(e.target.value))} /></label><label className="text-sm font-medium">Hotel category<select className={inputClass} value={form.categoryId} onChange={(e) => setField("categoryId", Number(e.target.value))}><option value={0}>No category</option>{categories.map((category) => <option key={category.id} value={Number(category.id)}>{category.name}</option>)}</select></label><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.isHouseboat} onChange={(event) => setField("isHouseboat", event.target.checked)} /> Houseboat</label><label className="text-sm font-medium">Hotel email <span className="font-normal text-slate-500">(optional)</span><input className={inputClass} type="email" value={form.hotelEmail} onChange={(e) => setField("hotelEmail", e.target.value)} placeholder="hotel@example.com" /></label><label className="text-sm font-medium">Hotel phone <span className="font-normal text-slate-500">(optional)</span><input className={inputClass} type="tel" value={form.hotelMobile} onChange={(e) => setField("hotelMobile", e.target.value)} placeholder="Contact number" /></label><label className="text-sm font-medium md:col-span-2">Address<textarea className={inputClass} value={form.address} onChange={(e) => setField("address", e.target.value)} /></label><label className="text-sm font-medium md:col-span-2">Image URL<input className={inputClass} value={form.imageUrl} onChange={(e) => setField("imageUrl", e.target.value)} /></label><label className="text-sm font-medium">Check-in time<input className={inputClass} value={form.checkInTime} onChange={(e) => setField("checkInTime", e.target.value)} /></label><label className="text-sm font-medium">Check-out time<input className={inputClass} value={form.checkOutTime} onChange={(e) => setField("checkOutTime", e.target.value)} /></label><label className="text-sm font-medium">Latitude<input className={inputClass} value={form.latitude} onChange={(e) => setField("latitude", e.target.value)} /></label><label className="text-sm font-medium">Longitude<input className={inputClass} value={form.longitude} onChange={(e) => setField("longitude", e.target.value)} /></label><label className="text-sm font-medium">Status<select className={inputClass} value={form.status} onChange={(e) => setField("status", Number(e.target.value))}><option value={1}>Active</option><option value={0}>Inactive</option></select></label></div>
      <label className="block text-sm font-medium">Description<textarea className="mt-1 min-h-28 w-full rounded border p-2" value={form.description} onChange={(e) => setField("description", e.target.value)} /></label><label className="block text-sm font-medium">Facilities <span className="font-normal text-slate-500">(comma separated)</span><textarea className="mt-1 min-h-20 w-full rounded border p-2" value={form.facilities} onChange={(e) => setField("facilities", e.target.value)} /></label><label className="block text-sm font-medium">Amenities <span className="font-normal text-slate-500">(comma separated)</span><textarea className="mt-1 min-h-20 w-full rounded border p-2" value={form.amenities} onChange={(e) => setField("amenities", e.target.value)} /></label>
      <section className="rounded border bg-slate-50 p-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-medium">Hotel photos</h3><p className="text-xs text-slate-500">The first upload becomes primary. JPEG, PNG, or WebP up to 10 MB.</p></div><label className="cursor-pointer rounded bg-violet-600 px-3 py-2 text-sm text-white">{galleryBusy ? "Uploading…" : "Add photos"}<input className="hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={galleryBusy} onChange={uploadMainImages} /></label></div><div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">{(hotel.images || []).map((image) => <div className="overflow-hidden rounded border bg-white" key={image.id}><img className="h-24 w-full object-cover" src={resolveUploadUrl(image.url)} alt={hotel.name} /><div className="flex items-center justify-between gap-2 p-2 text-xs"><button type="button" disabled={galleryBusy || image.isPrimary} className="text-violet-700 disabled:text-slate-400" onClick={() => void makePrimary(image.id)}>{image.isPrimary ? "Primary" : "Make primary"}</button><button type="button" disabled={galleryBusy} className="text-red-600" onClick={() => void removeImage(image.id)}>Remove</button></div></div>)}{!(hotel.images || []).length && <p className="col-span-full text-sm text-slate-500">No VSR gallery images uploaded.</p>}</div></section>
      <section className="rounded border bg-slate-50 p-4"><h3 className="font-medium">Room photos</h3><p className="text-xs text-slate-500">Use the TBO room code or a stable room reference so room thumbnails can be reused in live VSR results.</p><div className="mt-3 grid gap-3 md:grid-cols-3"><input className="rounded border p-2" placeholder="Room reference" value={roomRefCode} onChange={(e) => setRoomRefCode(e.target.value)} /><input className="rounded border p-2" placeholder="Room title" value={roomTitle} onChange={(e) => setRoomTitle(e.target.value)} /><label className="cursor-pointer rounded border bg-white p-2 text-center text-sm text-violet-700">Add room photos<input className="hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={galleryBusy} onChange={uploadRoomImages} /></label></div><div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">{(hotel.roomGallery || []).map((image) => <div className="overflow-hidden rounded border bg-white" key={image.id}><img className="h-24 w-full object-cover" src={resolveUploadUrl(image.url)} alt={image.roomTitle} /><p className="truncate p-2 text-xs text-slate-600" title={image.roomTitle}>{image.roomTitle}</p></div>)}{!(hotel.roomGallery || []).length && <p className="col-span-full text-sm text-slate-500">No VSR room gallery images uploaded.</p>}</div></section>
      <div><div className="mb-2 flex items-center justify-between"><h3 className="font-medium">Reviews</h3><button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => setReviews([...reviews, { rating: 5, title: "", comment: "", author: "" }])}>Add review</button></div>{reviews.map((review, index) => <div className="mb-2 grid gap-2 rounded border p-2 md:grid-cols-4" key={index}><input className="rounded border p-2" placeholder="Rating" type="number" min={1} max={5} value={review.rating ?? ""} onChange={(e) => setReviews(reviews.map((item, i) => i === index ? { ...item, rating: Number(e.target.value) } : item))} /><input className="rounded border p-2" placeholder="Title" value={review.title || ""} onChange={(e) => setReviews(reviews.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} /><input className="rounded border p-2 md:col-span-2" placeholder="Comment" value={review.comment || ""} onChange={(e) => setReviews(reviews.map((item, i) => i === index ? { ...item, comment: e.target.value } : item))} /><input className="rounded border p-2" placeholder="Author" value={review.author || ""} onChange={(e) => setReviews(reviews.map((item, i) => i === index ? { ...item, author: e.target.value } : item))} /><button type="button" className="text-left text-xs text-red-600" onClick={() => setReviews(reviews.filter((_, i) => i !== index))}>Remove review</button></div>)}</div><button disabled={saving} className="rounded bg-violet-600 px-4 py-2 text-white disabled:opacity-50">{saving ? "Saving…" : "Save all master details"}</button></form>
      <form onSubmit={runPricePreview} className="h-fit min-w-0 space-y-4 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Live VSR price preview</h2>
        <p className="text-sm text-slate-500">Prices are fetched only when requested and are not stored in the master record.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            Check-in
            <SharedDatePicker
              label="Check-in"
              value={priceForm.checkIn}
              placeholder="Check-in"
              triggerClassName="mt-1 h-10 w-full"
              parseValue={parseYmd}
              formatValue={formatYmd}
              onChange={(value) => setPriceForm({
                ...priceForm,
                checkIn: value,
                checkOut: priceForm.checkOut && priceForm.checkOut < value ? "" : priceForm.checkOut,
              })}
            />
          </label>
          <label className="text-sm">
            Check-out
            <SharedDatePicker
              label="Check-out"
              value={priceForm.checkOut}
              placeholder="Check-out"
              minDate={parseYmd(priceForm.checkIn)}
              defaultMonth={parseYmd(priceForm.checkIn)}
              triggerClassName="mt-1 h-10 w-full"
              parseValue={parseYmd}
              formatValue={formatYmd}
              onChange={(value) => setPriceForm({ ...priceForm, checkOut: value })}
            />
          </label>
          <label className="text-sm">
            Rooms
            <input min={1} type="number" className={inputClass} value={priceForm.rooms} onChange={(e) => setPriceForm({ ...priceForm, rooms: Number(e.target.value) })} />
          </label>
          <label className="text-sm">
            Adults
            <input min={1} type="number" className={inputClass} value={priceForm.adults} onChange={(e) => setPriceForm({ ...priceForm, adults: Number(e.target.value) })} />
          </label>
          <label className="text-sm">
            Children
            <input
              min={0}
              max={MAX_CHILDREN_PER_ROOM}
              type="number"
              className={inputClass}
              value={priceForm.childAges.length}
              onChange={(e) => changeChildCount(Number(e.target.value))}
            />
          </label>
          <label className="text-sm">
            Meal plan
            <input className={inputClass} placeholder="Optional" value={priceForm.mealPlanCode} onChange={(e) => setPriceForm({ ...priceForm, mealPlanCode: e.target.value })} />
          </label>
          {priceForm.childAges.map((age, index) => (
            <label className="text-sm" key={index}>
              Child {index + 1} age
              <input
                required
                type="number"
                min={0}
                max={MAX_CHILD_AGE}
                step={1}
                className={inputClass}
                value={age}
                onChange={(e) => changeChildAge(index, e.target.value)}
              />
            </label>
          ))}
        </div>
        <button disabled={priceLoading} className="rounded bg-slate-800 px-4 py-2 text-white disabled:opacity-50">
          {priceLoading ? "Checking VSR…" : "Check live prices"}
        </button>
        {priceResult && (
          <div className={`rounded border p-3 text-sm ${priceResult.status === "AVAILABLE" ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}>
            <strong>{priceResult.status}</strong>
            {priceResult.message && <p className="mt-1">{priceResult.message}</p>}
            {priceResult.options?.map((option, index) => (
              <div className="mt-3 border-t pt-2" key={index}>
                <b>{option.roomType || "Room"}</b> · {option.mealPlan || "—"}
                <p>₹ {Number(option.totalStayPrice ?? option.price ?? 0).toLocaleString("en-IN")}</p>
                <p className="text-xs text-slate-500">Total for requested rooms · full stay, before itinerary margin</p>
              </div>
            ))}
          </div>
        )}
        {priceResult?.providerExchanges?.map(({ request, response }, index, exchanges) => (
          <details className="rounded border text-sm" key={index}>
            <summary className="cursor-pointer rounded px-3 py-3 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              VSR/TBO request and response{exchanges.length > 1 ? ` (${index + 1})` : ""}
            </summary>
            <div className="space-y-3 border-t p-3">
              <div>
                <h3 className="mb-1 font-medium">Request body</h3>
                <pre tabIndex={0} aria-label="VSR/TBO request body" className="max-h-64 overflow-auto rounded bg-slate-50 p-3 text-xs text-slate-800">{JSON.stringify(request, null, 2)}</pre>
              </div>
              <div>
                <h3 className="mb-1 font-medium">Response body{response && ` · HTTP ${response.httpStatus}`}</h3>
                {response?.body != null ? (
                  <pre tabIndex={0} aria-label="VSR/TBO response body" className="max-h-64 overflow-auto rounded bg-slate-50 p-3 text-xs text-slate-800">{JSON.stringify(response.body, null, 2)}</pre>
                ) : (
                  <p className="text-slate-600">{response ? "VSR/TBO returned no JSON response body." : "No HTTP response received from VSR/TBO."}</p>
                )}
              </div>
            </div>
          </details>
        ))}
      </form>
    </div>
  </div>;
}

