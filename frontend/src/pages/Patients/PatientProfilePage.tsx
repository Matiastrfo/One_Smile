import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Pencil, Trash2, Activity, FileText, CalendarPlus, Heart, Save, User, Camera, Wallet, MessageCircle, X, Mail, FlaskConical, DollarSign, StickyNote } from "lucide-react";

function whatsappUrl(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}`;
}
import { useNavigate, useLocation } from "react-router-dom";
import { getPatientReport, addTreatment, updateTreatment, deleteTreatment, getOdontogram, updateTooth, updateDentitionMode, updatePatient, uploadPatientPhoto, getPatientImages, uploadPatientImage, deletePatientImage, getDiagnosticImages, uploadDiagnosticImage, deleteDiagnosticImage, getPatientBudgets, createPatientBudget, updateBudgetStatus, deletePatientBudget, sendDocumentByEmail, getAccountEntries, addAccountEntry, deleteAccountEntry, addMedicalReport, deleteMedicalReport } from "../../api/patientApi";
import type { PatientImage, Budget, BudgetItem, AccountEntryItem, Currency } from "../../types";
import { formatMoney, CURRENCY_LABEL, CURRENCY_SYMBOL } from "../../utils/money";
import { downloadBudgetPdf } from "../../utils/odontogramPdf";
import { downloadMedicalHistoryPdf, downloadTreatmentsPdf, downloadOdontogramPdf, downloadFullHistoryPdf, downloadConsentPdf, type ConsentType, getTreatmentsPdfBase64, getBudgetPdfBase64, getConsentPdfBase64, downloadAdmisionPdf, getAdmisionPdfBase64, downloadAccountStatementPdf } from "../../utils/odontogramPdf";
import { getFaceLabels } from "../../utils/toothFaces";
import type { PatientReport, DentalPiece, Treatment, TreatmentType, TreatmentColor, ToothFace } from "../../types";
import Odontogram, { type DentitionMode, toChildNumber } from "../../components/Odontogram/Odontogram";
import { PriceListModal } from "../../components/Odontogram/PriceListModal";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../../components/ui/select";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";

const COUNTRIES = ["Argentina", "Uruguay", "Chile", "Paraguay", "Bolivia", "Brasil", "Perú", "Colombia", "Venezuela", "Ecuador", "México", "España", "Estados Unidos", "Otro"];

function calculateAge(birthDate: string): number | null {
  const [y, m, d] = birthDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const birth = new Date(y, m - 1, d);
  if (isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const hasHadBirthdayThisYear = today.getMonth() > birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate());
  if (!hasHadBirthdayThisYear) age--;
  return age >= 0 ? age : null;
}

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const patientId = parseInt(id || "0");
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmDialog = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [activeTab, setActiveTab] = useState<"filiatorio" | "history" | "treatments" | "odontogram" | "cuenta-corriente" | "imagenes" | "presupuesto" | "consentimiento">((location.state as any)?.openTab ?? "odontogram");
  const [consentTooth, setConsentTooth] = useState("");
  const [consentProcedureDetail, setConsentProcedureDetail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([{ description: "", quantity: 1, unit_price: 0 }]);
  const [budgetNotes, setBudgetNotes] = useState("");
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [imageFilter, setImageFilter] = useState<string>("ALL");
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [imgUploadForm, setImgUploadForm] = useState({ treatment_type: "GENERAL", description: "" });
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [diagFilter, setDiagFilter] = useState<string>("ALL");
  const [diagUploadForm, setDiagUploadForm] = useState({ category: "Radiografía", description: "" });
  const [newDiagCategory, setNewDiagCategory] = useState("");
  const diagImageInputRef = useRef<HTMLInputElement>(null);
  const [ccModal, setCcModal] = useState<{ type: "trabajo" | "pago" } | null>(null);
  const [ccCurrency, setCcCurrency] = useState<Currency>("ARS");
  const [ccForm, setCcForm] = useState({ date: new Date().toISOString().split("T")[0], detail: "", amount: "" });
  const [odontogramPartialStart, setOdontogramPartialStart] = useState<number | null>(null);
  const [dentitionMode, setDentitionMode] = useState<DentitionMode>('adulto');
  const [showPriceList, setShowPriceList] = useState(false);
  const [medicalHistory, setMedicalHistory] = useState({ blood_type: "", allergies: "", diseases: "", medications: "", observations: "" });
  const [filiatorio, setFiliatorio] = useState({
    name: "", dni: "", phone: "",
    last_name: "", social_security: "", social_security_number: "",
    address: "", province: "", city: "", country: "", email: "", birth_date: "",
  });
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isTreatmentModalOpen, setIsTreatmentModalOpen] = useState(false);
  const [editingTreatment, setEditingTreatment] = useState<Treatment | null>(null);
  const [treatmentData, setTreatmentData] = useState({ description: "", price: "", date_time: new Date().toISOString().split("T")[0] });

  const { data: odontogramPieces = [], isLoading: isOdontogramLoading } = useQuery<DentalPiece[]>({
    queryKey: ["odontogram", patientId],
    queryFn: () => getOdontogram(patientId),
  });

  const TREATMENT_LABELS: Record<TreatmentType, string | null> = {
    NONE: null,
    CARIES: "Caries",
    FILLING: "Obturación",
    EXTRACTION_PENDING: "Extracción indicada",
    EXTRACTED: "Extraído",
    ABSENT: "Ausente",
    CROWN: "Corona",
    RX: "Radiografía",
    IMPLANT: "Implante",
    PERNO: "Perno",
    ENDODONCIA: "Endodoncia",
    PROTESIS: "Prótesis",
    PROTESIS_PARCIAL: "Prótesis parcial",
    PUENTE: "Puente",
  };

  const autoAddTreatment = (toothNumber: number, treatmentType: TreatmentType, update?: { color: string | null; faces: string[] }, dentition?: DentitionMode, isOverlay = false) => {
    const label = TREATMENT_LABELS[treatmentType];
    if (!label) return;
    const displayToothNumber = dentition === 'nino' ? (toChildNumber(toothNumber) ?? toothNumber) : toothNumber;
    const faceStr = update?.faces?.length ? ` (${getFaceLabels(update.faces, toothNumber)})` : '';
    const description = `${label} - Pieza ${displayToothNumber}${faceStr}`;
    const today = new Date().toISOString().split("T")[0];
    addTreatment(patientId, {
      description, price: 0, date_time: today, tooth_number: toothNumber,
      odontogram_type: treatmentType,
      odontogram_color: update?.color ?? null,
      odontogram_faces: update?.faces ? JSON.stringify(update.faces) : '[]',
      dentition: dentition ?? null,
      is_overlay: isOverlay,
    })
      .then(() => queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] }))
      .catch(() => {});
  };

  const autoDeleteTreatmentForTooth = (toothNumber: number, archOnly = false, directOnly = false, sameTypeOnly?: TreatmentType, sameColorOnly?: string | null) => {
    const treatments = report?.treatments ?? [];
    const matches = treatments.filter(t => {
      const archTeeth = (t as any).arch_teeth;
      if (archOnly) {
        // Registros nuevos: arch_teeth contiene el diente
        if (archTeeth && archTeeth.split(",").map(Number).includes(toothNumber)) return true;
        // Registros viejos (sin arch_teeth): si el tooth_number coincide y es un tratamiento de arcada
        const archTypes = ['PROTESIS_PARCIAL', 'PUENTE', 'PROTESIS'];
        if (!archTeeth && (t as any).tooth_number === toothNumber && archTypes.includes((t as any).odontogram_type)) return true;
        return false;
      }
      if (directOnly) {
        // Solo borrar el registro directo del diente (no arch records, no overlays de otros)
        if ((t as any).tooth_number !== toothNumber || archTeeth) return false;
        // Si se pide sameTypeOnly, sólo reemplazar el registro que sea del mismo tipo de tratamiento
        // (ej: se agregaron más caras a la misma caries). Si el diente pasa a OTRO tipo de tratamiento,
        // el registro anterior es un evento clínico distinto y se preserva en el historial.
        if (sameTypeOnly && (t as any).odontogram_type !== sameTypeOnly) return false;
        // Mismo criterio para el color: una obturación roja en vestibular y una verde en distal
        // son dos eventos clínicos distintos aunque compartan tipo — no hay que borrar la primera
        // al agregar la segunda, solo cuando se extiende la MISMA caries (mismo color) a más caras.
        if (sameTypeOnly && sameColorOnly !== undefined && (t as any).odontogram_color !== sameColorOnly) return false;
        return true;
      }
      if ((t as any).tooth_number === toothNumber) return true;
      if (archTeeth) {
        return archTeeth.split(",").map(Number).includes(toothNumber);
      }
      return false;
    });
    if (matches.length === 0) return;
    Promise.all(
      matches.filter(t => t.id).map(t => deleteTreatment(patientId, t.id!))
    ).then(() => queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] }))
     .catch(() => {});
  };

  const toothMutation = useMutation({
    mutationFn: ({ toothNumber, update }: { toothNumber: number; update: { treatment_type: TreatmentType; color: TreatmentColor | null; faces: ToothFace[] }; dentition?: DentitionMode }) =>
      updateTooth(patientId, toothNumber, update),
    onSuccess: (_, { toothNumber, update, dentition }) => {
      setOdontogramPartialStart(null);
      queryClient.invalidateQueries({ queryKey: ["odontogram", patientId] });
      if (update.treatment_type === 'NONE') {
        autoDeleteTreatmentForTooth(toothNumber, false, true);
      } else {
        // Reemplaza el registro anterior sólo si es el mismo tipo Y color (ej: más caras de la misma
        // caries). Si cambia el tipo o el color, es un evento clínico distinto y se preserva como historial.
        autoDeleteTreatmentForTooth(toothNumber, false, true, update.treatment_type, update.color);
        autoAddTreatment(toothNumber, update.treatment_type, { color: update.color, faces: update.faces }, dentition);
      }
    },
    onError: () => toast.error("Error al guardar el cambio en el odontograma"),
  });

  const archMutation = useMutation({
    mutationFn: ({ toothNumbers, update }: { toothNumbers: number[]; update: { treatment_type: TreatmentType; color: TreatmentColor | null; faces: ToothFace[] }; dentition?: DentitionMode }) =>
      Promise.all(toothNumbers.map(n => updateTooth(patientId, n, update))),
    onSuccess: (_, { toothNumbers, update, dentition }) => {
      setOdontogramPartialStart(null);
      queryClient.invalidateQueries({ queryKey: ["odontogram", patientId] });
      if (update.treatment_type === 'NONE') {
        toothNumbers.forEach(n => autoDeleteTreatmentForTooth(n, true));
      } else {
        const label = TREATMENT_LABELS[update.treatment_type];
        if (!label) return;
        const displayNumbers = dentition === 'nino' ? toothNumbers.map(n => toChildNumber(n) ?? n) : toothNumbers;
        const description = `${label} - Piezas ${displayNumbers.join(", ")}`;
        const today = new Date().toISOString().split("T")[0];
        addTreatment(patientId, {
          description, price: 0, date_time: today,
          tooth_number: toothNumbers[0],
          odontogram_type: update.treatment_type,
          odontogram_color: update.color ?? null,
          odontogram_faces: '[]',
          arch_teeth: toothNumbers.join(","),
          dentition: dentition ?? null,
        })
          .then(() => queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] }))
          .catch(() => {});
      }
    },
    onError: () => toast.error("Error al guardar el cambio en el odontograma"),
  });

  const { data: report, isLoading } = useQuery<PatientReport>({
    queryKey: ["patientReport", patientId],
    queryFn: () => getPatientReport(patientId),
  });

  const dentitionModeMutation = useMutation({
    mutationFn: (mode: DentitionMode) => updateDentitionMode(patientId, mode),
    onError: () => toast.error("Error al guardar el tipo de odontograma"),
  });

  const handleDentitionModeChange = (mode: DentitionMode) => {
    setDentitionMode(mode);
    dentitionModeMutation.mutate(mode);
  };

  useEffect(() => {
    if (report) {
      const p = report.patient as any;
      setDentitionMode(p.dentition_mode === 'nino' ? 'nino' : 'adulto');
      setMedicalHistory({
        blood_type: p.blood_type ?? "",
        allergies: p.allergies ?? "",
        diseases: p.diseases ?? "",
        medications: p.medications ?? "",
        observations: p.observations ?? "",
      });
      setFiliatorio({
        name: p.name ?? "",
        dni: p.dni ?? "",
        phone: p.phone ?? "",
        last_name: p.last_name ?? "",
        social_security: p.social_security ?? "",
        social_security_number: p.social_security_number ?? "",
        address: p.address ?? "",
        province: p.province ?? "",
        city: p.city ?? "",
        country: p.country ?? "",
        email: p.email ?? "",
        birth_date: p.birth_date ?? "",
      });
    }
    // Solo re-sincroniza cuando cambia de paciente (navegación), no en cada refetch del
    // mismo paciente (ej: subir una foto invalida ["patientReport"] y trae un objeto
    // `patient` con nueva referencia aunque el resto de los campos no cambió) — si
    // dependiéramos del objeto completo, cualquier mutación no relacionada pisaría lo
    // que el usuario esté escribiendo en Datos Filiatorios / Historia Clínica.
  }, [report?.patient.id]);

  const medicalHistoryMutation = useMutation({
    mutationFn: () => updatePatient(patientId, { ...(report!.patient as any), ...medicalHistory }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] });
      toast.success("Historia clínica guardada");
    },
    onError: () => toast.error("Error al guardar la historia clínica"),
  });

  const filiatoryMutation = useMutation({
    mutationFn: () => updatePatient(patientId, { ...(report!.patient as any), ...filiatorio }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] });
      toast.success("Datos filiatorios guardados");
    },
    onError: () => toast.error("Error al guardar los datos filiatorios"),
  });

  const photoMutation = useMutation({
    mutationFn: (file: File) => uploadPatientPhoto(patientId, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] }),
    onError: () => toast.error("Error al subir la foto"),
  });

  const startCamera = async () => {
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      toast.error("No se pudo acceder a la cámara. Verificá los permisos del navegador.");
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setShowCamera(false);
  };

  // Libera la cámara si el usuario navega a otro paciente (o cierra la pestaña) con el modal abierto,
  // en vez de cerrarla con el botón — evita dejar el dispositivo de cámara tomado indefinidamente.
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, []);

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext("2d")!.drawImage(videoRef.current, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) return;
      photoMutation.mutate(new File([blob], "foto_camara.jpg", { type: "image/jpeg" }));
      stopCamera();
    }, "image/jpeg", 0.92);
  };

  const closeTreatmentModal = () => {
    setIsTreatmentModalOpen(false);
    setEditingTreatment(null);
    setTreatmentData({ description: "", price: "", date_time: new Date().toISOString().split("T")[0] });
  };

  const openTreatmentModalForCreate = () => {
    setEditingTreatment(null);
    setTreatmentData({ description: "", price: "", date_time: new Date().toISOString().split("T")[0] });
    setIsTreatmentModalOpen(true);
  };

  const openTreatmentModalForEdit = (treatment: Treatment) => {
    setEditingTreatment(treatment);
    setTreatmentData({
      description: treatment.description,
      price: String(treatment.price ?? ""),
      date_time: treatment.date_time,
    });
    setIsTreatmentModalOpen(true);
  };

  const deleteTreatmentMutation = useMutation({
    mutationFn: (treatmentId: number) => deleteTreatment(patientId, treatmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] });
      queryClient.invalidateQueries({ queryKey: ["odontogram", patientId] });
    },
    onError: () => toast.error("Error al eliminar el tratamiento"),
  });

  const [newNoteText, setNewNoteText] = useState("");

  const addNoteMutation = useMutation({
    mutationFn: (description: string) => addMedicalReport(patientId, { description, date_time: new Date().toISOString() }),
    onSuccess: () => {
      setNewNoteText("");
      queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] });
      toast.success("Nota agregada");
    },
    onError: () => toast.error("Error al agregar la nota"),
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (reportId: number) => deleteMedicalReport(patientId, reportId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] });
      toast.success("Nota eliminada");
    },
    onError: () => toast.error("Error al eliminar la nota"),
  });

  const treatmentMutation = useMutation({
    mutationFn: (data: { description: string; price: string; date_time: string }) => {
      const payload = { ...data, price: parseFloat(data.price) || 0 };
      return editingTreatment?.id
        ? updateTreatment(patientId, editingTreatment.id, payload)
        : addTreatment(patientId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patientReport", patientId] });
      closeTreatmentModal();
    },
    onError: (error: any) => {
      toast.error("Error al guardar el tratamiento: " + (error.response?.data?.detail || error.message));
    }
  });


  const { data: accountEntries = [] } = useQuery<AccountEntryItem[]>({
    queryKey: ["accountEntries", patientId],
    queryFn: () => getAccountEntries(patientId),
    enabled: activeTab === "cuenta-corriente",
  });

  const addEntryMutation = useMutation({
    mutationFn: () => addAccountEntry(patientId, {
      date: ccForm.date,
      detail: ccForm.detail,
      debe: ccModal?.type === "trabajo" ? parseFloat(ccForm.amount) || 0 : 0,
      haber: ccModal?.type === "pago" ? parseFloat(ccForm.amount) || 0 : 0,
      currency: ccCurrency,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accountEntries", patientId] });
      queryClient.invalidateQueries({ queryKey: ["accountSummary"] });
      setCcModal(null);
      setCcForm({ date: new Date().toISOString().split("T")[0], detail: "", amount: "" });
    },
    onError: () => toast.error("Error al guardar el movimiento"),
  });

  const deleteEntryMutation = useMutation({
    mutationFn: (id: number) => deleteAccountEntry(patientId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accountEntries", patientId] });
      queryClient.invalidateQueries({ queryKey: ["accountSummary"] });
    },
  });

  const { data: budgets = [] } = useQuery<Budget[]>({
    queryKey: ["patientBudgets", patientId],
    queryFn: () => getPatientBudgets(patientId),
    enabled: activeTab === "presupuesto",
  });

  const createBudgetMutation = useMutation({
    mutationFn: () => createPatientBudget(patientId, { patient_id: patientId, status: "PENDING", notes: budgetNotes, items: budgetItems.filter(i => i.description.trim()) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["patientBudgets", patientId] });
      setBudgetItems([{ description: "", quantity: 1, unit_price: 0 }]);
      setBudgetNotes("");
      setShowBudgetForm(false);
    },
    onError: () => toast.error("Error al guardar el presupuesto"),
  });

  const deleteBudgetMutation = useMutation({
    mutationFn: (id: number) => deletePatientBudget(patientId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patientBudgets", patientId] }),
  });

  const updateBudgetStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => updateBudgetStatus(patientId, id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patientBudgets", patientId] }),
  });

  const { data: patientImages = [] } = useQuery<PatientImage[]>({
    queryKey: ["patientImages", patientId],
    queryFn: () => getPatientImages(patientId),
    enabled: activeTab === "history",
  });

  const uploadImageMutation = useMutation({
    mutationFn: (file: File) => uploadPatientImage(patientId, file, imgUploadForm.treatment_type, imgUploadForm.description),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patientImages", patientId] }),
    onError: () => toast.error("Error al subir la imagen"),
  });

  const deleteImageMutation = useMutation({
    mutationFn: (imageId: number) => deletePatientImage(patientId, imageId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["patientImages", patientId] }),
  });

  const { data: diagnosticImages = [] } = useQuery<any[]>({
    queryKey: ["diagnosticImages", patientId],
    queryFn: () => getDiagnosticImages(patientId),
    enabled: activeTab === "history",
  });

  const uploadDiagnosticMutation = useMutation({
    mutationFn: (file: File) => uploadDiagnosticImage(patientId, file, diagUploadForm.category, diagUploadForm.description),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["diagnosticImages", patientId] }),
    onError: () => toast.error("Error al subir la imagen"),
  });

  const deleteDiagnosticMutation = useMutation({
    mutationFn: (imageId: number) => deleteDiagnosticImage(patientId, imageId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["diagnosticImages", patientId] }),
  });


  if (isLoading) return <div className="p-8 text-center animate-pulse">Cargando Historia Clínica...</div>;
  if (!report) return <div className="p-8 text-center text-red-500">Paciente no encontrado.</div>;

  return (
    <>
    <div className="space-y-6 pb-10">
      <div className="flex items-center gap-4">
        <Link to="/patients" className="p-2 hover:bg-accent hover:text-primary rounded-full transition-colors">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center h-12 w-12 rounded-xl bg-accent text-primary shrink-0">
            <FileText className="h-6 w-6" />
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Historia Clínica</h2>
              <p className="text-muted-foreground">Paciente: <span className="font-semibold text-foreground">{report.patient.name}</span> (DNI: {report.patient.dni})</p>
            </div>
            <button
              onClick={() => downloadFullHistoryPdf({ ...(report.patient as any), ...medicalHistory, ...filiatorio }, odontogramPieces, report.treatments)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent border border-border/60 hover:bg-muted transition-colors text-sm font-semibold"
              title="Exportar historia clínica completa en PDF"
            >
              <FileText className="h-4 w-4 text-primary" /> Exportar completo
            </button>
            {(report.patient as any).phone && (
              <a
                href={whatsappUrl((report.patient as any).phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20 transition-colors text-sm font-semibold"
                title={`WhatsApp: ${(report.patient as any).phone}`}
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-2 p-1.5 bg-card border border-border/60 rounded-2xl shadow-sm">
        <button
          onClick={() => setActiveTab("filiatorio")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "filiatorio" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <User className="h-4 w-4" /> Datos Filiatorios
        </button>
        <button
          onClick={() => setActiveTab("cuenta-corriente")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "cuenta-corriente" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <Wallet className="h-4 w-4" /> Cuenta Corriente
        </button>
        <button
          onClick={() => setActiveTab("presupuesto")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "presupuesto" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <FileText className="h-4 w-4" /> Presupuesto
        </button>
        <button
          onClick={() => setActiveTab("consentimiento")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "consentimiento" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <FileText className="h-4 w-4" /> Consentimiento
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "history" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <Heart className="h-4 w-4" /> Ficha Médica
        </button>
        <button
          onClick={() => setActiveTab("treatments")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "treatments" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <Activity className="h-4 w-4" /> Tratamientos
        </button>
        <button
          onClick={() => setActiveTab("odontogram")}
          className={`px-4 py-2.5 font-medium text-sm flex items-center gap-2 rounded-xl transition-colors ${activeTab === "odontogram" ? "bg-primary text-primary-foreground shadow-md shadow-primary/30" : "text-muted-foreground hover:bg-accent hover:text-primary"}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/></svg>
          Odontograma
        </button>
      </div>

      <div className="mt-6">
        {/* TAB: Datos Filiatorios */}
        {activeTab === "filiatorio" && (
          <div className="space-y-6 max-w-3xl">
            {/* Foto del paciente */}
            <div className="flex items-center gap-6 p-5 bg-card border border-border/60 rounded-2xl">
              <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) photoMutation.mutate(f); e.target.value = ""; }} />
              <div className="relative shrink-0 group">
                {(report.patient as any).photo_path ? (
                  <img
                    src={`${import.meta.env.VITE_API_URL || "http://localhost:8000"}${(report.patient as any).photo_path}`}
                    alt="Foto del paciente"
                    onClick={() => setLightboxImg(`${import.meta.env.VITE_API_URL || "http://localhost:8000"}${(report.patient as any).photo_path}`)}
                    className="h-24 w-24 rounded-2xl object-cover ring-2 ring-primary/30 cursor-pointer hover:opacity-90 transition-opacity"
                    title="Ver foto ampliada"
                  />
                ) : (
                  <button onClick={() => photoInputRef.current?.click()} className="h-24 w-24 rounded-2xl bg-accent flex items-center justify-center text-primary" title="Subir foto desde archivo">
                    <User className="h-12 w-12" />
                  </button>
                )}
                <button
                  onClick={() => photoInputRef.current?.click()}
                  title="Subir foto desde archivo"
                  className="absolute -bottom-1.5 -right-1.5 h-8 w-8 rounded-full bg-primary text-primary-foreground shadow-md shadow-primary/30 flex items-center justify-center hover:bg-primary/90 transition-colors"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2">
                <p className="font-bold text-lg">{filiatorio.last_name ? `${filiatorio.name} ${filiatorio.last_name}` : filiatorio.name}</p>
                <p className="text-sm text-muted-foreground">DNI: {filiatorio.dni || "—"}</p>
                <div className="flex gap-2 mt-2">
                  <button onClick={() => photoInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-border/60 rounded-xl hover:bg-accent transition-colors">
                    <Camera className="h-3.5 w-3.5" /> Subir archivo
                  </button>
                  <button onClick={startCamera}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors shadow-sm">
                    <Camera className="h-3.5 w-3.5" /> Tomar foto
                  </button>
                </div>
              </div>
            </div>

            {/* Campos filiatorios */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "Nombre", key: "name" },
                { label: "Apellido", key: "last_name" },
                { label: "DNI", key: "dni" },
                { label: "Fecha de nacimiento", key: "birth_date", type: "date" },
                { label: "Teléfono", key: "phone" },
                { label: "Correo electrónico", key: "email", type: "email" },
                { label: "Obra social", key: "social_security" },
                { label: "N° de obra social", key: "social_security_number" },
                { label: "Dirección", key: "address" },
                { label: "País", key: "country" },
                { label: "Localidad", key: "city" },
                { label: "Provincia", key: "province" },
              ].map(f => (
                <div key={f.label} className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">{f.label}</label>
                  {f.key === "country" ? (
                    <Select value={filiatorio.country} onValueChange={v => setFiliatorio(prev => ({ ...prev, country: v }))}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar país" />
                      </SelectTrigger>
                      <SelectContent>
                        {COUNTRIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : f.key === "birth_date" ? (
                    <div className="flex items-center gap-2.5">
                      <input
                        type={f.type || "text"}
                        value={filiatorio.birth_date ?? ""}
                        onChange={e => setFiliatorio(prev => ({ ...prev, birth_date: e.target.value }))}
                        className="flex-1 min-w-0 border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-shadow disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      {(() => {
                        const age = filiatorio.birth_date ? calculateAge(filiatorio.birth_date) : null;
                        return age !== null ? (
                          <span className="shrink-0 flex items-baseline gap-1 px-3 py-2 rounded-xl bg-primary/10 border border-primary/30 text-primary whitespace-nowrap">
                            <span className="text-lg font-bold leading-none">{age}</span>
                            <span className="text-xs font-semibold">año{age !== 1 ? "s" : ""}</span>
                          </span>
                        ) : null;
                      })()}
                    </div>
                  ) : (
                    <input
                      type={f.type || "text"}
                      value={(filiatorio as any)[f.key!] ?? ""}
                      onChange={e => setFiliatorio(prev => ({ ...prev, [f.key!]: e.target.value }))}
                      className="w-full border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-shadow disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => filiatoryMutation.mutate()}
                disabled={filiatoryMutation.isPending}
                className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30 hover:shadow-lg hover:shadow-primary/40 transition-all disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {filiatoryMutation.isPending ? "Guardando..." : "Guardar datos filiatorios"}
              </button>
            </div>
          </div>
        )}

        {/* TAB: Historia Clínica */}
        {activeTab === "history" && (
          <div className="space-y-6">
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-foreground">Grupo sanguíneo</label>
                <select
                  value={medicalHistory.blood_type}
                  onChange={e => setMedicalHistory({ ...medicalHistory, blood_type: e.target.value })}
                  className="w-full border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-shadow"
                >
                  <option value="">No especificado</option>
                  {["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(bt => (
                    <option key={bt} value={bt}>{bt}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Alergias</label>
              <textarea
                value={medicalHistory.allergies}
                onChange={e => setMedicalHistory({ ...medicalHistory, allergies: e.target.value })}
                placeholder="Ej: Penicilina, látex, anestesia local..."
                rows={3}
                className="w-full border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary resize-none transition-shadow"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Enfermedades / Antecedentes</label>
              <textarea
                value={medicalHistory.diseases}
                onChange={e => setMedicalHistory({ ...medicalHistory, diseases: e.target.value })}
                placeholder="Ej: Diabetes tipo 2, hipertensión, HIV..."
                rows={3}
                className="w-full border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary resize-none transition-shadow"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Medicamentos actuales</label>
              <textarea
                value={medicalHistory.medications}
                onChange={e => setMedicalHistory({ ...medicalHistory, medications: e.target.value })}
                placeholder="Ej: Metformina 500mg, enalapril 10mg..."
                rows={3}
                className="w-full border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary resize-none transition-shadow"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Observaciones generales</label>
              <textarea
                value={medicalHistory.observations}
                onChange={e => setMedicalHistory({ ...medicalHistory, observations: e.target.value })}
                placeholder="Notas adicionales sobre el paciente..."
                rows={4}
                className="w-full border border-input bg-background text-foreground px-3 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary resize-none transition-shadow"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => downloadMedicalHistoryPdf({ ...report!.patient as any, ...medicalHistory })}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border border-border/60 bg-muted/40 hover:bg-muted transition-colors"
              >
                <FileText className="h-4 w-4" />
                Descargar ficha médica PDF
              </button>
              <button
                onClick={() => medicalHistoryMutation.mutate()}
                disabled={medicalHistoryMutation.isPending}
                className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30 hover:shadow-lg hover:shadow-primary/40 transition-all disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {medicalHistoryMutation.isPending ? "Guardando..." : "Guardar ficha médica"}
              </button>
            </div>

          </div>

          {/* Imágenes clínicas y escáner, debajo de la ficha médica */}
          <div className="space-y-4">
            {(() => {
              const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
              const IMAGE_LABELS: Record<string, string> = {
                GENERAL: "General", CARIES: "Caries", FILLING: "Obturación", EXTRACTION_PENDING: "Extracción indicada",
                EXTRACTED: "Extraído", CROWN: "Corona", RX: "Radiografía", IMPLANT: "Implante",
                PERNO: "Perno", ENDODONCIA: "Endodoncia", PROTESIS: "Prótesis",
                PROTESIS_PARCIAL: "Prótesis parcial", PUENTE: "Puente", CARESTREAM: "Escáner",
              };
              const clinicalTypes = Object.keys(IMAGE_LABELS).filter(t => t !== "CARESTREAM");
              const types = clinicalTypes;
              const clinicalImages = patientImages.filter(i => i.treatment_type !== "CARESTREAM");
              const carestreamImages = patientImages.filter(i => i.treatment_type === "CARESTREAM");
              const filtered = imageFilter === "ALL" ? clinicalImages : clinicalImages.filter(i => i.treatment_type === imageFilter);
              const groups = types.filter(t => clinicalImages.some(i => i.treatment_type === t));
              return (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-foreground">Imágenes clínicas</h3>
                  <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden"
                    onChange={e => {
                      Array.from(e.target.files || []).forEach(f => uploadImageMutation.mutate(f));
                      e.target.value = "";
                    }} />

                  {/* Controles de upload */}
                  <div className="flex flex-wrap items-end gap-3 p-4 bg-muted/30 border border-border/60 rounded-xl">
                    <div className="space-y-1 flex-1 min-w-[140px]">
                      <label className="text-xs font-semibold text-muted-foreground">Tipo de tratamiento</label>
                      <select
                        value={imgUploadForm.treatment_type}
                        onChange={e => setImgUploadForm(f => ({ ...f, treatment_type: e.target.value }))}
                        className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        {types.map(t => <option key={t} value={t}>{IMAGE_LABELS[t]}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1 flex-1 min-w-[160px]">
                      <label className="text-xs font-semibold text-muted-foreground">Descripción <span className="font-normal">(opcional)</span></label>
                      <input type="text" value={imgUploadForm.description}
                        onChange={e => setImgUploadForm(f => ({ ...f, description: e.target.value }))}
                        placeholder="Ej: Rx preoperatoria pieza 36"
                        className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                    </div>
                    <button onClick={() => imageInputRef.current?.click()} disabled={uploadImageMutation.isPending}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30 disabled:opacity-50 shrink-0">
                      <Plus className="h-4 w-4" />
                      {uploadImageMutation.isPending ? "Subiendo..." : "Subir imagen"}
                    </button>
                  </div>

                  {clinicalImages.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground py-6 border border-dashed border-border/60 rounded-xl">No hay imágenes cargadas.</p>
                  ) : (
                    <>
                      {/* Filtros */}
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => setImageFilter("ALL")}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${imageFilter === "ALL" ? "bg-primary text-primary-foreground border-primary" : "border-border/60 hover:bg-accent"}`}>
                          Todos ({clinicalImages.length})
                        </button>
                        {groups.map(t => (
                          <button key={t} onClick={() => setImageFilter(t)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${imageFilter === t ? "bg-primary text-primary-foreground border-primary" : "border-border/60 hover:bg-accent"}`}>
                            {IMAGE_LABELS[t]} ({patientImages.filter(i => i.treatment_type === t).length})
                          </button>
                        ))}
                      </div>

                      {/* Galería agrupada: una tarjeta por tratamiento, acomodadas lado a lado */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                        {(imageFilter === "ALL" ? groups : [imageFilter]).map(group => {
                          const imgs = filtered.filter(i => i.treatment_type === group);
                          if (imgs.length === 0) return null;
                          return (
                            <div key={group} className="space-y-2 p-3 rounded-xl border border-border/60 bg-muted/20">
                              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{IMAGE_LABELS[group] ?? group}</h4>
                              <div className="grid grid-cols-3 gap-2">
                                {imgs.map(img => (
                                  <div key={img.id} className="rounded-xl border border-border/60 bg-card overflow-hidden">
                                    <div className="relative aspect-square">
                                      <img src={`${API_BASE}${img.file_path}`} alt={img.description || IMAGE_LABELS[img.treatment_type]}
                                        className="w-full h-full object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                        onClick={() => setLightboxImg(`${API_BASE}${img.file_path}`)} />
                                      <div className="absolute top-1 left-1 text-[0.5rem] font-bold bg-black/60 text-white px-1 py-0.5 rounded">{img.date}</div>
                                    </div>
                                    {img.description && (
                                      <p className="text-[0.5625rem] text-muted-foreground px-1.5 pt-1 truncate">{img.description}</p>
                                    )}
                                    <button
                                      onClick={async () => { if (await confirmDialog({ message: "¿Eliminar esta imagen?", confirmLabel: "Eliminar", danger: true })) deleteImageMutation.mutate(img.id!); }}
                                      className="w-full flex items-center justify-center gap-1 py-1 text-[0.625rem] font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                    >
                                      <Trash2 className="h-3 w-3" /> Eliminar
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                {/* Sección Escáner */}
                <div className="pt-4 border-t border-border/60 space-y-3">
                  <h3 className="text-sm font-bold text-foreground">Escáner</h3>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{carestreamImages.length} imagen{carestreamImages.length !== 1 ? "es" : ""}</span>
                    <button
                      onClick={() => {
                        setImgUploadForm({ treatment_type: "CARESTREAM", description: "" });
                        imageInputRef.current?.click();
                      }}
                      disabled={uploadImageMutation.isPending}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-semibold shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> Subir scanner
                    </button>
                  </div>
                  {carestreamImages.length === 0 ? (
                    <p className="text-center text-xs text-muted-foreground py-5 border border-dashed border-border/60 rounded-xl">No hay scanners cargados.</p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-3">
                      {carestreamImages.map(img => (
                        <div key={img.id} className="rounded-xl border border-border/60 bg-card overflow-hidden">
                          <div className="relative aspect-square">
                            <img src={`${API_BASE}${img.file_path}`} alt="Escáner"
                              className="w-full h-full object-cover cursor-pointer hover:opacity-90 transition-opacity"
                              onClick={() => setLightboxImg(`${API_BASE}${img.file_path}`)} />
                            <div className="absolute top-1 left-1 text-[0.5rem] font-bold bg-black/60 text-white px-1 py-0.5 rounded">{img.date}</div>
                          </div>
                          {img.description && <p className="text-[0.5625rem] text-muted-foreground px-1.5 pt-1 truncate">{img.description}</p>}
                          <button
                            onClick={async () => { if (await confirmDialog({ message: "¿Eliminar este scanner?", confirmLabel: "Eliminar", danger: true })) deleteImageMutation.mutate(img.id!); }}
                            className="w-full flex items-center justify-center gap-1 py-1 text-[0.625rem] font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="h-3 w-3" /> Eliminar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              );
            })()}
          </div>

          {/* Diagnóstico del paciente: radiografías, tomografías, panorámicas, y categorías propias */}
          <div className="space-y-4">
            {(() => {
              const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
              const DEFAULT_DIAG_CATEGORIES = ["Radiografía", "Tomografía", "Panorámica"];
              const usedCategories = Array.from(new Set(diagnosticImages.map((i: any) => i.category))) as string[];
              const diagCategories = Array.from(new Set([...DEFAULT_DIAG_CATEGORIES, ...usedCategories]));
              const diagFiltered = diagFilter === "ALL" ? diagnosticImages : diagnosticImages.filter((i: any) => i.category === diagFilter);
              const diagGroups = diagCategories.filter(c => diagnosticImages.some((i: any) => i.category === c));

              return (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-foreground">Diagnóstico del paciente</h3>
                  <input ref={diagImageInputRef} type="file" accept="image/*" multiple className="hidden"
                    onChange={e => {
                      Array.from(e.target.files || []).forEach(f => uploadDiagnosticMutation.mutate(f));
                      e.target.value = "";
                    }} />

                  {/* Controles de upload */}
                  <div className="flex flex-wrap items-end gap-3 p-4 bg-muted/30 border border-border/60 rounded-xl">
                    <div className="space-y-1 flex-1 min-w-[140px]">
                      <label className="text-xs font-semibold text-muted-foreground">Categoría</label>
                      <select
                        value={diagUploadForm.category}
                        onChange={e => {
                          if (e.target.value === "__new__") return;
                          setDiagUploadForm(f => ({ ...f, category: e.target.value }));
                        }}
                        className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        {diagCategories.map(c => <option key={c} value={c}>{c}</option>)}
                        <option value="__new__" disabled>── agregar nueva abajo ──</option>
                      </select>
                    </div>
                    <div className="space-y-1 min-w-[160px]">
                      <label className="text-xs font-semibold text-muted-foreground">Nueva categoría <span className="font-normal">(opcional)</span></label>
                      <div className="flex gap-1.5">
                        <input type="text" value={newDiagCategory}
                          onChange={e => setNewDiagCategory(e.target.value)}
                          placeholder="Ej: Fotografía intraoral"
                          className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                        <button type="button"
                          onClick={() => {
                            const trimmed = newDiagCategory.trim();
                            if (!trimmed) return;
                            setDiagUploadForm(f => ({ ...f, category: trimmed }));
                            setNewDiagCategory("");
                          }}
                          disabled={!newDiagCategory.trim()}
                          className="px-3 py-2 rounded-xl text-sm font-semibold border border-border/60 bg-muted/40 hover:bg-muted transition-colors disabled:opacity-50 shrink-0"
                        >
                          Usar
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1 flex-1 min-w-[160px]">
                      <label className="text-xs font-semibold text-muted-foreground">Descripción <span className="font-normal">(opcional)</span></label>
                      <input type="text" value={diagUploadForm.description}
                        onChange={e => setDiagUploadForm(f => ({ ...f, description: e.target.value }))}
                        placeholder="Ej: Rx panorámica preoperatoria"
                        className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                    </div>
                    <button onClick={() => diagImageInputRef.current?.click()} disabled={uploadDiagnosticMutation.isPending}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30 disabled:opacity-50 shrink-0">
                      <Plus className="h-4 w-4" />
                      {uploadDiagnosticMutation.isPending ? "Subiendo..." : `Subir a "${diagUploadForm.category}"`}
                    </button>
                  </div>

                  {diagnosticImages.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground py-6 border border-dashed border-border/60 rounded-xl">No hay imágenes de diagnóstico cargadas.</p>
                  ) : (
                    <>
                      {/* Filtros */}
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => setDiagFilter("ALL")}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${diagFilter === "ALL" ? "bg-primary text-primary-foreground border-primary" : "border-border/60 hover:bg-accent"}`}>
                          Todos ({diagnosticImages.length})
                        </button>
                        {diagGroups.map(c => (
                          <button key={c} onClick={() => setDiagFilter(c)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${diagFilter === c ? "bg-primary text-primary-foreground border-primary" : "border-border/60 hover:bg-accent"}`}>
                            {c} ({diagnosticImages.filter((i: any) => i.category === c).length})
                          </button>
                        ))}
                      </div>

                      {/* Galería agrupada por categoría, acomodadas lado a lado */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                        {(diagFilter === "ALL" ? diagGroups : [diagFilter]).map(group => {
                          const imgs = diagFiltered.filter((i: any) => i.category === group);
                          if (imgs.length === 0) return null;
                          return (
                            <div key={group} className="space-y-2 p-3 rounded-xl border border-border/60 bg-muted/20">
                              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{group}</h4>
                              <div className="grid grid-cols-3 gap-2">
                                {imgs.map((img: any) => (
                                  <div key={img.id} className="rounded-xl border border-border/60 bg-card overflow-hidden">
                                    <div className="relative aspect-square">
                                      <img src={`${API_BASE}${img.file_path}`} alt={img.description || group}
                                        className="w-full h-full object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                        onClick={() => setLightboxImg(`${API_BASE}${img.file_path}`)} />
                                      <div className="absolute top-1 left-1 text-[0.5rem] font-bold bg-black/60 text-white px-1 py-0.5 rounded">{img.date}</div>
                                    </div>
                                    {img.description && (
                                      <p className="text-[0.5625rem] text-muted-foreground px-1.5 pt-1 truncate">{img.description}</p>
                                    )}
                                    <button
                                      onClick={async () => { if (await confirmDialog({ message: "¿Eliminar esta imagen?", confirmLabel: "Eliminar", danger: true })) deleteDiagnosticMutation.mutate(img.id!); }}
                                      className="w-full flex items-center justify-center gap-1 py-1 text-[0.625rem] font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                    >
                                      <Trash2 className="h-3 w-3" /> Eliminar
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
          </div>
        )}

        {/* TAB: Tratamientos */}
        {activeTab === "treatments" && (
          <div className="space-y-4">
            <div className="flex justify-end gap-3">
              <button
                onClick={() => downloadTreatmentsPdf(report.patient.name, report.treatments)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-border/60 bg-muted/40 hover:bg-muted transition-colors"
              >
                <FileText className="h-4 w-4" /> Descargar PDF
              </button>
              {(report.patient as any).email && (
                <button
                  disabled={sendingEmail}
                  onClick={async () => {
                    setSendingEmail(true);
                    try {
                      const b64 = getTreatmentsPdfBase64(report.patient.name, report.treatments);
                      await sendDocumentByEmail({ toEmail: (report.patient as any).email, patientName: report.patient.name, subject: `Historial de tratamientos - ${report.patient.name}`, docType: "tratamientos", pdfBase64: b64, filename: `tratamientos_${report.patient.name}.pdf` });
                      toast.success("Email enviado correctamente");
                    } catch (e: any) { toast.error(e.response?.data?.detail || "Error al enviar el email"); }
                    finally { setSendingEmail(false); }
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-border/60 bg-muted/40 hover:bg-muted transition-colors disabled:opacity-50"
                >
                  <Mail className="h-4 w-4" /> {sendingEmail ? "Enviando..." : "Enviar por email"}
                </button>
              )}
              <button onClick={openTreatmentModalForCreate} className="bg-primary text-primary-foreground px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium shadow-md shadow-primary/30 hover:shadow-lg hover:shadow-primary/40 transition-shadow">
                <Plus className="h-4 w-4" /> Nuevo Tratamiento
              </button>
            </div>
            {report.treatments.length === 0 ? (
              <p className="text-muted-foreground p-6 bg-muted/20 rounded-2xl text-center border border-dashed border-border/60">No hay tratamientos registrados.</p>
            ) : (
              <div className="rounded-2xl border border-border/60 overflow-hidden shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Fecha</th>
                      <th className="px-4 py-3 font-semibold">Profesional</th>
                      <th className="px-4 py-3 font-semibold">Descripción</th>
                      <th className="px-4 py-3 font-semibold">Odontograma</th>
                      <th className="px-4 py-3 font-semibold text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {report.treatments.map(t => (
                      <tr key={t.id} className="hover:bg-muted/50">
                        <td className="px-4 py-3 whitespace-nowrap">{t.date_time}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs">{t.professional_email || 'Desconocido'}</td>
                        <td className="px-4 py-3">{t.description}</td>
                        <td className="px-4 py-3 text-xs">
                          {t.dentition === 'nino' ? (
                            <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 font-semibold">Niño</span>
                          ) : t.dentition === 'adulto' ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">Adulto</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right flex items-center justify-end gap-2">
                          <button onClick={() => openTreatmentModalForEdit(t)} className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-accent text-primary hover:bg-accent/70 transition-colors" title="Editar tratamiento">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={async () => { if (await confirmDialog({ message: "¿Eliminár este tratamiento?", confirmLabel: "Eliminar", danger: true })) deleteTreatmentMutation.mutate(t.id!) }}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
                            title="Eliminar tratamiento"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}


        {/* TAB: Odontograma */}
        {activeTab === "odontogram" && (
          <div className="space-y-4">
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowPriceList(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-border/60 bg-muted/40 hover:bg-muted transition-colors"
              >
                <DollarSign className="h-4 w-4 text-primary" />
                Lista de precios
              </button>
              <button
                onClick={() => downloadOdontogramPdf(report.patient.name, odontogramPieces)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-border/60 bg-muted/40 hover:bg-muted transition-colors"
              >
                <FileText className="h-4 w-4" />
                Informe PDF
              </button>
              <button
                onClick={() => setActiveTab("cuenta-corriente")}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border/60 text-sm font-semibold hover:bg-accent transition-colors"
              >
                <Wallet className="h-4 w-4 text-primary" />
                Cuenta Corriente
              </button>
              <button
                onClick={() => navigate('/laboratorio', { state: { patientId, patientName: report?.patient.name } })}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border/60 text-sm font-semibold hover:bg-accent transition-colors"
              >
                <FlaskConical className="h-4 w-4 text-primary" />
                Laboratorio
              </button>
              <button
                onClick={() => navigate('/appointments', { state: { preselectedPatientId: patientId } })}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all shadow-md shadow-primary/30"
              >
                <CalendarPlus className="h-4 w-4" />
                Agendar turno
              </button>
            </div>
            {isOdontogramLoading ? (
              <p className="text-center p-6 text-muted-foreground animate-pulse">Cargando odontograma...</p>
            ) : (
              <Odontogram
                pieces={odontogramPieces}
                patientName={report?.patient.name ?? ''}
                treatments={report?.treatments ?? []}
                onToothUpdate={(toothNumber, update, dentition) =>
                  toothMutation.mutate({ toothNumber, update, dentition })
                }
                onArchUpdate={(toothNumbers, update, dentition) =>
                  archMutation.mutate({ toothNumbers, update, dentition })
                }
                partialStart={odontogramPartialStart}
                onSetPartialStart={setOdontogramPartialStart}
                onAddOverlay={(toothNumber, update, dentition) => {
                  // Reemplaza el overlay anterior del mismo tipo Y color en vez de acumular uno nuevo por cada click
                  autoDeleteTreatmentForTooth(toothNumber, false, true, update.treatment_type, update.color);
                  autoAddTreatment(toothNumber, update.treatment_type, { color: update.color, faces: update.faces }, dentition, true);
                }}
                onDeleteTreatment={(treatmentId) =>
                  deleteTreatmentMutation.mutate(treatmentId)
                }
                dentitionMode={dentitionMode}
                onDentitionModeChange={handleDentitionModeChange}
              />
            )}
            {showPriceList && <PriceListModal onClose={() => setShowPriceList(false)} />}

            <div className="bg-card border border-border/60 rounded-2xl p-5 space-y-4">
              <h3 className="flex items-center gap-2 font-semibold text-foreground">
                <StickyNote className="h-4 w-4 text-primary" />
                Notas del Odontograma
              </h3>
              <div className="flex gap-3">
                <textarea
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Escribí una nota sobre el odontograma..."
                  rows={2}
                  className="flex-1 rounded-xl border border-border/60 bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <button
                  onClick={() => newNoteText.trim() && addNoteMutation.mutate(newNoteText.trim())}
                  disabled={!newNoteText.trim() || addNoteMutation.isPending}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed h-fit"
                >
                  <Save className="h-4 w-4" />
                  Guardar
                </button>
              </div>
              <div className="space-y-2">
                {(report?.medical_reports ?? []).length === 0 && (
                  <p className="text-sm text-muted-foreground">No hay notas registradas todavía.</p>
                )}
                {[...(report?.medical_reports ?? [])]
                  .sort((a, b) => (b.date_time || "").localeCompare(a.date_time || ""))
                  .map((noteItem) => (
                    <div key={noteItem.id} className="flex items-start justify-between gap-3 rounded-xl border border-border/50 bg-muted/30 px-3 py-2">
                      <div>
                        <p className="text-sm text-foreground whitespace-pre-wrap">{noteItem.description}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {noteItem.date_time ? new Date(noteItem.date_time).toLocaleString("es-AR") : ""}
                          {noteItem.professional_email ? ` · ${noteItem.professional_email}` : ""}
                        </p>
                      </div>
                      <button
                        onClick={async () => {
                          if (await confirmDialog({ message: "¿Eliminar esta nota del odontograma?", confirmLabel: "Eliminar", danger: true })) {
                            deleteNoteMutation.mutate(noteItem.id!);
                          }
                        }}
                        className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors shrink-0"
                        title="Eliminar nota"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: Cuenta Corriente */}
        {activeTab === "cuenta-corriente" && (() => {
          const fmt = (n: number) => formatMoney(n, ccCurrency);
          // Pesos y dólares son dos cuentas independientes: jamás se suman entre sí.
          const entriesOf = (c: Currency) => accountEntries.filter(e => e.currency === c);
          const balanceOf = (c: Currency) => entriesOf(c).reduce((s, e) => s + e.debe - e.haber, 0);
          const activeEntries = entriesOf(ccCurrency);
          let saldo = 0;
          const rows = activeEntries.map(e => {
            saldo += e.debe - e.haber;
            return { ...e, saldo };
          });
          const totalDebe = activeEntries.reduce((s, e) => s + e.debe, 0);
          const totalHaber = activeEntries.reduce((s, e) => s + e.haber, 0);
          const saldoFinal = totalDebe - totalHaber;

          return (
            <div className="space-y-4 max-w-4xl">
              {/* Saldos de las dos cuentas, siempre visibles. Tocar una tarjeta cambia de cuenta. */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(["ARS", "USD"] as Currency[]).map(c => {
                  const b = balanceOf(c);
                  const hasEntries = entriesOf(c).length > 0;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCcCurrency(c)}
                      className={`text-left rounded-2xl border p-5 transition-all ${ccCurrency === c ? "border-primary ring-2 ring-primary/30 bg-primary/5" : "border-border/60 bg-card hover:bg-muted/40"}`}
                    >
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saldo en {CURRENCY_LABEL[c].toLowerCase()}</p>
                      <p className={`text-2xl font-bold tabular-nums ${b > 0 ? "text-rose-600" : b < 0 ? "text-emerald-600" : "text-foreground"}`}>{formatMoney(Math.abs(b), c)}</p>
                      <p className="text-xs text-muted-foreground">{!hasEntries ? "Sin movimientos" : b > 0 ? "El paciente debe" : b < 0 ? "A favor del paciente" : "Al día"}</p>
                    </button>
                  );
                })}
              </div>

              {/* Selector de cuenta + botones principales */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex p-1 rounded-xl bg-muted/50 border border-border/60">
                  {(["ARS", "USD"] as Currency[]).map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCcCurrency(c)}
                      className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${ccCurrency === c ? "bg-card shadow text-primary" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {CURRENCY_LABEL[c]}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => { setCcModal({ type: "trabajo" }); setCcForm({ date: new Date().toISOString().split("T")[0], detail: "", amount: "" }); }}
                  className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30 hover:bg-primary/90 transition-all"
                >
                  <Plus className="h-4 w-4" /> Trabajo
                </button>
                <button
                  onClick={() => { setCcModal({ type: "pago" }); setCcForm({ date: new Date().toISOString().split("T")[0], detail: "Pago", amount: "" }); }}
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold shadow-md shadow-emerald-600/30 hover:bg-emerald-700 transition-all"
                >
                  <Plus className="h-4 w-4" /> Pago
                </button>
                <button
                  onClick={() => downloadAccountStatementPdf(report.patient.name, activeEntries, ccCurrency)}
                  disabled={activeEntries.length === 0}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border border-border/60 bg-muted/40 hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileText className="h-4 w-4" /> Descargar PDF · {CURRENCY_LABEL[ccCurrency]}
                </button>
              </div>

              {/* Tabla */}
              <div className="rounded-2xl border border-border/60 overflow-hidden shadow-sm bg-card">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 border-b border-border/60">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-xs uppercase tracking-wider text-muted-foreground w-28">Fecha</th>
                      <th className="px-4 py-3 text-left font-semibold text-xs uppercase tracking-wider text-muted-foreground">Detalle</th>
                      <th className="px-4 py-3 text-right font-semibold text-xs uppercase tracking-wider text-muted-foreground w-32">Debe</th>
                      <th className="px-4 py-3 text-right font-semibold text-xs uppercase tracking-wider text-muted-foreground w-32">Haber</th>
                      <th className="px-4 py-3 text-right font-semibold text-xs uppercase tracking-wider text-muted-foreground w-32">Saldo</th>
                      <th className="px-4 py-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {rows.length === 0 ? (
                      <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground text-sm">Sin movimientos en {CURRENCY_LABEL[ccCurrency].toLowerCase()}.</td></tr>
                    ) : rows.map((row, i) => (
                      <tr key={row.id ?? i} className={`hover:bg-muted/30 transition-colors ${row.haber > 0 ? "bg-emerald-50/30 dark:bg-emerald-950/20" : ""}`}>
                        <td className="px-4 py-3 text-muted-foreground tabular-nums whitespace-nowrap">{row.date}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{row.detail}</p>
                          {row.professional_name && <p className="text-xs text-muted-foreground">{row.professional_name}</p>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">
                          {row.debe > 0 ? fmt(row.debe) : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-emerald-600">
                          {row.haber > 0 ? fmt(row.haber) : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className={`px-4 py-3 text-right tabular-nums font-bold ${row.saldo > 0 ? "text-rose-600" : row.saldo < 0 ? "text-emerald-600" : "text-muted-foreground"}`}>
                          {fmt(Math.abs(row.saldo))}{row.saldo < 0 ? " ↑" : ""}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={async () => { if (await confirmDialog({ message: "¿Eliminar este movimiento?", confirmLabel: "Eliminar", danger: true })) deleteEntryMutation.mutate(row.id!); }}
                            className="p-1 rounded text-muted-foreground/40 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {/* Totales */}
                  {rows.length > 0 && (
                    <tfoot className="border-t-2 border-border/60 bg-muted/40">
                      <tr>
                        <td className="px-4 py-3 font-bold text-sm" colSpan={2}>TOTALES</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums">{fmt(totalDebe)}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-600">{fmt(totalHaber)}</td>
                        <td className={`px-4 py-3 text-right font-black tabular-nums text-base ${saldoFinal > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          {fmt(Math.abs(saldoFinal))}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          );
        })()}


        {/* TAB: Consentimiento Informado */}
        {activeTab === "consentimiento" && (() => {
          const consents: { type: ConsentType; label: string; desc: string; color: string }[] = [
            { type: "extraccion",         label: "Extracción dental",           desc: "Simple o quirúrgica",          color: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50" },
            { type: "endodoncia",         label: "Endodoncia",                  desc: "Tratamiento de conductos",     color: "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50" },
            { type: "implante",           label: "Implante dental",             desc: "Colocación quirúrgica",        color: "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50" },
            { type: "protesis_fija",      label: "Prótesis fija",               desc: "Coronas y puentes",            color: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50" },
            { type: "protesis_removible", label: "Prótesis removible",          desc: "Parcial removible",            color: "bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-900/50" },
            { type: "periodoncia",        label: "Cirugía periodontal",         desc: "Tratamiento de encías",        color: "bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 hover:bg-green-100 dark:hover:bg-green-900/50" },
            { type: "cosmeticos",         label: "Procedimientos cosméticos",   desc: "Prácticas estéticas",          color: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50" },
            { type: "biopsia",            label: "Biopsia",                     desc: "Toma de material",             color: "bg-fuchsia-50 dark:bg-fuchsia-950/40 border-fuchsia-200 dark:border-fuchsia-800 text-fuchsia-700 dark:text-fuchsia-300 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900/50" },
            { type: "odontopediatria",    label: "Odontopediatría",             desc: "Menores de edad",              color: "bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50" },
            { type: "ortodoncia",         label: "Ortodoncia",                  desc: "Ortodoncia / ortopedia",       color: "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50" },
          ];
          const profName = (report as any).professional_name ?? "";
          const fullNameForAdmision = report.patient.name + ((report.patient as any).last_name ? ` ${(report.patient as any).last_name}` : "");
          return (
            <div className="space-y-5 max-w-2xl">
              <div>
                <h3 className="text-base font-bold mb-1">Consentimiento Informado</h3>
                <p className="text-sm text-muted-foreground">Seleccioná el tipo de tratamiento para generar el PDF con los datos del paciente, descripción del procedimiento, riesgos y firmas.</p>
              </div>

              <div className="flex flex-wrap gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">Pieza/s dentaria/s (opcional)</label>
                  <input type="text" value={consentTooth} onChange={e => setConsentTooth(e.target.value)}
                    placeholder="Ej: 36, 37"
                    className="w-48 border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">Práctica específica (para consentimiento cosmético)</label>
                  <input type="text" value={consentProcedureDetail} onChange={e => setConsentProcedureDetail(e.target.value)}
                    placeholder="Ej: Carillas de resina"
                    className="w-64 border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {consents.map(c => {
                  const fullName = report.patient.name + ((report.patient as any).last_name ? ` ${(report.patient as any).last_name}` : "");
                  return (
                    <div key={c.type} className={`flex items-center gap-3 p-4 rounded-2xl border ${c.color}`}>
                      <button
                        onClick={() => downloadConsentPdf(fullName, report.patient.dni ?? "", profName, c.type, consentTooth || undefined, false, consentProcedureDetail || undefined)}
                        className="flex items-center gap-3 flex-1 text-left"
                      >
                        <div className="flex items-center justify-center h-10 w-10 rounded-xl bg-white/70 shrink-0">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm">{c.label}</p>
                          <p className="text-xs opacity-70">{c.desc}</p>
                        </div>
                      </button>
                      {(report.patient as any).email && (
                        <button disabled={sendingEmail} title="Enviar por email"
                          onClick={async () => {
                            setSendingEmail(true);
                            try {
                              const b64 = getConsentPdfBase64(fullName, report.patient.dni ?? "", profName, c.type, consentTooth || undefined, consentProcedureDetail || undefined);
                              await sendDocumentByEmail({ toEmail: (report.patient as any).email, patientName: fullName, subject: `Consentimiento informado - ${c.label}`, docType: "consentimiento", pdfBase64: b64, filename: `consentimiento_${c.type}_${fullName}.pdf` });
                              toast.success("Email enviado correctamente");
                            } catch (e: any) { toast.error(e.response?.data?.detail || "Error al enviar el email"); }
                            finally { setSendingEmail(false); }
                          }}
                          className="p-1.5 rounded-lg bg-white/70 hover:bg-white transition-colors disabled:opacity-50 shrink-0">
                          <Mail className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-muted-foreground">Cada PDF incluye: datos del paciente y profesional, descripción del procedimiento, riesgos, cuidados post-operatorios y espacio para firma.</p>

              <div className="pt-3 border-t">
                <div className="flex items-center gap-3 p-4 rounded-2xl border bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900/60">
                  <button
                    onClick={() => downloadAdmisionPdf(fullNameForAdmision)}
                    className="flex items-center gap-3 flex-1 text-left"
                  >
                    <div className="flex items-center justify-center h-10 w-10 rounded-xl bg-white/70 shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">Ficha de Admisión de Paciente</p>
                      <p className="text-xs opacity-70">Historia clínica y datos filiatorios (2 páginas)</p>
                    </div>
                  </button>
                  {(report.patient as any).email && (
                    <button disabled={sendingEmail} title="Enviar por email"
                      onClick={async () => {
                        setSendingEmail(true);
                        try {
                          const b64 = getAdmisionPdfBase64(fullNameForAdmision);
                          await sendDocumentByEmail({ toEmail: (report.patient as any).email, patientName: fullNameForAdmision, subject: `Ficha de Admisión`, docType: "consentimiento", pdfBase64: b64, filename: `admision_${fullNameForAdmision}.pdf` });
                          toast.success("Email enviado correctamente");
                        } catch (e: any) { toast.error(e.response?.data?.detail || "Error al enviar el email"); }
                        finally { setSendingEmail(false); }
                      }}
                      className="p-1.5 rounded-lg bg-white/70 hover:bg-white transition-colors disabled:opacity-50 shrink-0">
                      <Mail className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB: Presupuesto */}
        {activeTab === "presupuesto" && (
          <div className="space-y-5 max-w-3xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">Presupuestos del paciente</h3>
              <button onClick={() => setShowBudgetForm(v => !v)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30">
                <Plus className="h-4 w-4" /> Nuevo presupuesto
              </button>
            </div>

            {showBudgetForm && (
              <div className="bg-card border border-border/60 rounded-2xl p-5 space-y-4">
                <h4 className="font-semibold text-sm">Nuevo presupuesto</h4>
                <div className="space-y-2">
                  <div className="grid grid-cols-[1fr_80px_110px_36px] gap-2 text-xs font-semibold text-muted-foreground px-1">
                    <span>Descripción</span><span className="text-center">Cant.</span><span className="text-center">Precio unit.</span><span />
                  </div>
                  {budgetItems.map((item, i) => (
                    <div key={i} className="grid grid-cols-[1fr_80px_110px_36px] gap-2">
                      <input type="text" value={item.description} placeholder="Ej: Extracción pieza 36"
                        onChange={e => setBudgetItems(items => items.map((it, j) => j === i ? { ...it, description: e.target.value } : it))}
                        className="border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                      <input type="number" min="1" value={item.quantity}
                        onChange={e => setBudgetItems(items => items.map((it, j) => j === i ? { ...it, quantity: parseInt(e.target.value) || 1 } : it))}
                        className="border border-input bg-background px-2 py-2 rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary" />
                      <input type="number" min="0" value={item.unit_price || ""}
                        placeholder="0"
                        onChange={e => setBudgetItems(items => items.map((it, j) => j === i ? { ...it, unit_price: parseFloat(e.target.value) || 0 } : it))}
                        className="border border-input bg-background px-2 py-2 rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary" />
                      <button onClick={() => setBudgetItems(items => items.length > 1 ? items.filter((_, j) => j !== i) : items)}
                        className="flex items-center justify-center h-9 w-9 rounded-xl border border-border/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-500 transition-colors">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => setBudgetItems(items => [...items, { description: "", quantity: 1, unit_price: 0 }])}
                    className="text-xs text-primary hover:underline font-medium">+ Agregar ítem</button>
                </div>
                <div className="flex justify-end">
                  <span className="text-sm font-bold">Total: ${budgetItems.reduce((s, i) => s + i.quantity * i.unit_price, 0).toLocaleString('es-AR')}</span>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Observaciones (opcional)</label>
                  <input type="text" value={budgetNotes} onChange={e => setBudgetNotes(e.target.value)}
                    placeholder="Ej: Precio sujeto a cambio según evolución"
                    className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowBudgetForm(false)} className="px-4 py-2 border rounded-xl text-sm hover:bg-muted/50">Cancelar</button>
                  <button onClick={() => createBudgetMutation.mutate()}
                    disabled={createBudgetMutation.isPending || budgetItems.every(i => !i.description.trim())}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold disabled:opacity-50">
                    {createBudgetMutation.isPending ? "Guardando..." : "Guardar presupuesto"}
                  </button>
                </div>
              </div>
            )}

            {budgets.length === 0 && !showBudgetForm ? (
              <p className="text-center text-muted-foreground py-10 border border-dashed border-border/60 rounded-2xl text-sm">No hay presupuestos registrados.</p>
            ) : budgets.map(budget => {
              const total = budget.items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
              const STATUS_MAP: Record<string, { label: string; cls: string }> = {
                PENDING:  { label: "Pendiente", cls: "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800" },
                ACCEPTED: { label: "Aceptado",  cls: "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 border-green-300 dark:border-green-800" },
                REJECTED: { label: "Rechazado", cls: "bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800" },
              };
              const st = STATUS_MAP[budget.status] ?? STATUS_MAP.PENDING;
              return (
                <div key={budget.id} className="bg-card border border-border/60 rounded-2xl overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3 border-b bg-muted/20">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-sm font-semibold">Presupuesto #{budget.id}</span>
                      <span className="text-xs text-muted-foreground">{budget.created_at}</span>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select value={budget.status}
                        onChange={e => updateBudgetStatusMutation.mutate({ id: budget.id!, status: e.target.value })}
                        className="text-xs border border-input bg-background rounded-lg px-2 py-1 focus:outline-none">
                        <option value="PENDING">Pendiente</option>
                        <option value="ACCEPTED">Aceptado</option>
                        <option value="REJECTED">Rechazado</option>
                      </select>
                      <button onClick={() => downloadBudgetPdf(report.patient.name, budget, budget.professional_name ?? "")}
                        className="p-1.5 hover:bg-accent rounded-lg text-primary" title="Descargar PDF">
                        <FileText className="h-4 w-4" />
                      </button>
                      {(report.patient as any).email && (
                        <button disabled={sendingEmail} title="Enviar por email"
                          onClick={async () => {
                            setSendingEmail(true);
                            try {
                              const b64 = getBudgetPdfBase64(report.patient.name, budget, budget.professional_name ?? "");
                              await sendDocumentByEmail({ toEmail: (report.patient as any).email, patientName: report.patient.name, subject: `Presupuesto - ${report.patient.name}`, docType: "presupuesto", pdfBase64: b64, filename: `presupuesto_${report.patient.name}.pdf` });
                              toast.success("Email enviado correctamente");
                            } catch (e: any) { toast.error(e.response?.data?.detail || "Error al enviar el email"); }
                            finally { setSendingEmail(false); }
                          }}
                          className="p-1.5 hover:bg-accent rounded-lg text-blue-500 disabled:opacity-50">
                          <Mail className="h-4 w-4" />
                        </button>
                      )}
                      <button onClick={async () => { if (await confirmDialog({ message: "¿Eliminar presupuesto?", confirmLabel: "Eliminar", danger: true })) deleteBudgetMutation.mutate(budget.id!); }}
                        className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-500 rounded-lg" title="Eliminar">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <table className="w-full text-sm">
                    <thead className="bg-muted/30">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-semibold text-muted-foreground">Descripción</th>
                        <th className="px-4 py-2 text-center text-xs font-semibold text-muted-foreground">Cant.</th>
                        <th className="px-4 py-2 text-right text-xs font-semibold text-muted-foreground">P. unit.</th>
                        <th className="px-4 py-2 text-right text-xs font-semibold text-muted-foreground">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {budget.items.map(item => (
                        <tr key={item.id}>
                          <td className="px-4 py-2">{item.description}</td>
                          <td className="px-4 py-2 text-center">{item.quantity}</td>
                          <td className="px-4 py-2 text-right">${item.unit_price.toLocaleString('es-AR')}</td>
                          <td className="px-4 py-2 text-right font-medium">${(item.quantity * item.unit_price).toLocaleString('es-AR')}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border/60 bg-muted/20">
                        <td colSpan={3} className="px-4 py-2.5 text-right font-bold text-sm">TOTAL</td>
                        <td className="px-4 py-2.5 text-right font-black text-base text-primary">${total.toLocaleString('es-AR')}</td>
                      </tr>
                    </tfoot>
                  </table>
                  {budget.notes && <p className="px-4 py-2 text-xs text-muted-foreground italic border-t">{budget.notes}</p>}
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Modal: Cámara */}
      {showCamera && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-card rounded-2xl shadow-2xl overflow-hidden w-full max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Camera className="h-4 w-4 text-primary" /> Tomar foto del paciente
              </h3>
              <button onClick={stopCamera} className="p-1.5 rounded-full hover:bg-muted transition-colors text-muted-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative bg-black">
              <video ref={videoRef} autoPlay playsInline className="w-full max-h-72 object-cover" />
            </div>
            <div className="flex gap-3 p-4">
              <button onClick={stopCamera}
                className="flex-1 px-4 py-2.5 border rounded-xl text-sm font-medium hover:bg-muted/50 transition-colors">
                Cancelar
              </button>
              <button onClick={capturePhoto} disabled={photoMutation.isPending}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold shadow-md shadow-primary/30 hover:shadow-lg transition-all disabled:opacity-50">
                <Camera className="h-4 w-4" />
                {photoMutation.isPending ? "Guardando..." : "Capturar foto"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Trabajo / Pago */}
      {ccModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-sm">
            <div className={`flex items-center justify-between p-5 border-b ${ccModal.type === "trabajo" ? "bg-primary/5" : "bg-emerald-50 dark:bg-emerald-950/40"}`}>
              <h3 className={`font-bold text-base ${ccModal.type === "trabajo" ? "text-primary" : "text-emerald-700 dark:text-emerald-300"}`}>
                {ccModal.type === "trabajo" ? "Ingresando Trabajo" : "Ingresando Pago"} en {CURRENCY_LABEL[ccCurrency].toLowerCase()}
              </h3>
              <button onClick={() => setCcModal(null)} className="p-1.5 rounded-full hover:bg-muted transition-colors text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Fecha</label>
                <input type="date" value={ccForm.date} onChange={e => setCcForm(f => ({ ...f, date: e.target.value }))}
                  className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Detalle</label>
                <input autoFocus type="text" value={ccForm.detail} onChange={e => setCcForm(f => ({ ...f, detail: e.target.value }))}
                  placeholder={ccModal.type === "trabajo" ? "Ej: Implante pieza 14" : "Ej: Pago en efectivo"}
                  className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {ccModal.type === "trabajo" ? `Debe (${CURRENCY_SYMBOL[ccCurrency]})` : `Haber (${CURRENCY_SYMBOL[ccCurrency]})`}
                </label>
                <input type="number" min="0" value={ccForm.amount || ""}
                  onChange={e => setCcForm(f => ({ ...f, amount: e.target.value }))}
                  placeholder="0"
                  className="w-full border border-input bg-background px-3 py-2 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
            </div>
            <div className="flex gap-3 p-5 pt-0">
              <button onClick={() => setCcModal(null)}
                className="flex-1 px-4 py-2.5 border rounded-xl text-sm font-medium hover:bg-muted/50">Cancelar</button>
              <button
                onClick={() => addEntryMutation.mutate()}
                disabled={!ccForm.detail.trim() || !ccForm.amount || addEntryMutation.isPending}
                className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 ${ccModal.type === "trabajo" ? "bg-primary hover:bg-primary/90" : "bg-emerald-600 hover:bg-emerald-700"}`}>
                {addEntryMutation.isPending ? "Guardando..." : "OK"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <img src={lightboxImg} alt="Imagen ampliada" className="max-w-full max-h-full rounded-xl shadow-2xl object-contain" />
          <button className="absolute top-4 right-4 text-white p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors">
            <X className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Modal: Tratamiento */}
      {isTreatmentModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-card rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex items-center justify-center h-10 w-10 rounded-xl bg-accent text-primary shrink-0">
                {editingTreatment ? <Pencil className="h-5 w-5" /> : <Activity className="h-5 w-5" />}
              </div>
              <h3 className="text-lg font-bold">{editingTreatment ? "Editar Tratamiento" : "Registrar Tratamiento"}</h3>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); treatmentMutation.mutate(treatmentData); }}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Fecha</label>
                  <input type="date" required value={treatmentData.date_time} onChange={e => setTreatmentData({...treatmentData, date_time: e.target.value})} className="w-full border rounded-xl px-3 py-2 bg-background focus:ring-2 focus:ring-primary focus:border-primary outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Descripción</label>
                  <textarea required value={treatmentData.description} onChange={e => setTreatmentData({...treatmentData, description: e.target.value})} className="w-full border rounded-xl px-3 py-2 bg-background h-24 resize-none focus:ring-2 focus:ring-primary focus:border-primary outline-none" placeholder="Detalle del tratamiento..."></textarea>
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={closeTreatmentModal} className="px-4 py-2 border rounded-xl text-sm font-medium hover:bg-muted/50 transition-colors">Cancelar</button>
                <button type="submit" disabled={treatmentMutation.isPending} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-medium shadow-md shadow-primary/30 hover:shadow-lg hover:shadow-primary/40 transition-shadow disabled:opacity-60">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}


    </div>
    </>
  );
}
