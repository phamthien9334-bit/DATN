import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaMapMarkerAlt, FaPhoneAlt, FaEnvelope, FaCheckCircle, FaSpinner } from 'react-icons/fa';
import { useTranslation } from "react-i18next";
import PageHeader from '../../components/common/PageHeader';

const ContactInfo = ({ icon, title, content }) => (
  <div className="flex items-start gap-5">
    <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center shrink-0 text-2xl shadow-xs">
      {icon}
    </div>
    <div>
      <h4 className="text-lg font-bold text-gray-900 mb-1">{title}</h4>
      <p className="text-gray-600 leading-relaxed whitespace-pre-line">{content}</p>
    </div>
  </div>
);

export default function Contact() {
  const { t } = useTranslation();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setError('');
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        setError(t(response.status === 429 ? 'contact.err_limit' : response.status === 422 ? 'contact.err_invalid' : 'contact.err_send'));
        return;
      }
      setIsSubmitted(true);
    } catch {
      setError(t('contact.err_send'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans bg-transparent">
      
      {/* Header */}
      <PageHeader
        eyebrow={t("contact.badge")}
        title={t("contact.title_1")}
        accent={t("contact.title_2")}
        description={t("contact.desc")}
        image="/images/intro.webp"
      />

      {/* Main Content */}
      <section className="max-w-[1600px] mx-auto px-6 lg:px-8 py-12 w-full relative z-10">
        <div className="flex flex-col lg:flex-row gap-16">
          
          {/* Left Column: Contact Info */}
          <motion.div 
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="w-full lg:w-5/12 flex flex-col gap-10"
          >
            <div className="bg-white p-6 md:p-8 lg:p-10 rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 flex-grow">
              <h3 className="text-3xl font-black text-gray-900 mb-8">{t("contact.info_title_1")} <span className="text-primary">{t("contact.info_title_2")}</span></h3>
              
              <div className="space-y-8 mb-10">
                <ContactInfo 
                  icon={<FaMapMarkerAlt />} 
                  title={t("contact.address_label")} 
                  content={t("contact.address_val").replace(/\\n/g, '\n')} 
                />
                <ContactInfo 
                  icon={<FaPhoneAlt />} 
                  title={t("contact.phone_label")} 
                  content="+84 076 316 618" 
                />
                <ContactInfo 
                  icon={<FaEnvelope />} 
                  title={t("contact.email_label")} 
                  content={"support@cassavahub.vn\ncontact@cassavahub.vn"} 
                />
              </div>

            </div>
          </motion.div>

          {/* Right Column: Contact Form */}
          <motion.div 
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="w-full lg:w-7/12"
          >
            <div className="bg-white p-6 md:p-8 lg:p-12 rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 h-full">
              <h3 className="text-3xl font-black text-gray-900 mb-2">{t("contact.form_title")}</h3>
              <p className="text-gray-500 mb-8">{t("contact.form_desc")}</p>

              <AnimatePresence mode="wait">
                {isSubmitted ? (
                  <motion.div 
                    key="success"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex flex-col items-center justify-center h-full py-16 text-center"
                  >
                    <motion.div 
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 200, damping: 15 }}
                      className="w-24 h-24 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mb-6 shadow-inner border-4 border-emerald-100"
                    >
                      <FaCheckCircle className="text-2xl lg:text-6xl" />
                    </motion.div>
                    <motion.h3 
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                      className="text-3xl font-black text-gray-900 mb-4"
                    >
                      {t("contact.success_title")}
                    </motion.h3>
                    <motion.p 
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                      className="text-gray-500 text-lg mb-8 max-w-md"
                    >
                      {t("contact.success_desc")}
                    </motion.p>
                    <motion.button 
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
                      onClick={() => setIsSubmitted(false)}
                      className="px-5 md:px-8 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors"
                    >
                      {t("contact.success_back")}
                    </motion.button>
                  </motion.div>
                ) : (
                  <motion.form 
                    key="form"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="space-y-6" 
                    onSubmit={handleSubmit}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-gray-700">{t("contact.f_name")}</label>
                        <input 
                          type="text" 
                          required
                          disabled={isSubmitting}
                          name="name"
                          aria-label={t("contact.f_name")}
                          maxLength={120}
                          placeholder={t("contact.f_name_ph")} 
                          className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-4 focus:ring-primary/12 focus:border-primary transition-all outline-none disabled:opacity-50"
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-gray-700">{t("contact.f_email")}</label>
                        <input 
                          type="email" 
                          required
                          disabled={isSubmitting}
                          name="email"
                          aria-label={t("contact.f_email")}
                          maxLength={200}
                          placeholder={t("contact.f_email_ph")} 
                          className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-4 focus:ring-primary/12 focus:border-primary transition-all outline-none disabled:opacity-50"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-bold text-gray-700">{t("contact.f_subject")}</label>
                      <input 
                        type="text" 
                        required
                        disabled={isSubmitting}
                        name="subject"
                          aria-label={t("contact.f_subject")}
                          maxLength={200}
                          placeholder={t("contact.f_subject_ph")} 
                        className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-4 focus:ring-primary/12 focus:border-primary transition-all outline-none disabled:opacity-50"
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-bold text-gray-700">{t("contact.f_msg")}</label>
                      <textarea 
                        rows="5"
                        required
                        disabled={isSubmitting}
                        name="message"
                          aria-label={t("contact.f_msg")}
                          maxLength={5000}
                          placeholder={t("contact.f_msg_ph")} 
                        className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-4 focus:ring-primary/12 focus:border-primary transition-all outline-none resize-none custom-scrollbar disabled:opacity-50"
                      ></textarea>
                    </div>

                    {error && <p role="alert" className="text-red-600 font-semibold text-sm">{error}</p>}

                    <button 
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full md:w-auto px-6 md:px-10 py-4 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/25 hover:bg-primary-dark hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 flex items-center justify-center gap-3 disabled:opacity-70 disabled:hover:translate-y-0"
                    >
                      {isSubmitting ? (
                        <>
                          <FaSpinner className="animate-spin w-5 h-5" /> {t("contact.sending")}
                        </>
                      ) : (
                        t("contact.btn_submit")
                      )}
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

        </div>
      </section>

      {/* Map Section */}
      <motion.section 
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="w-full h-[500px] lg:h-[700px] bg-gray-200 relative mt-auto"
      >
        <iframe 
          src="https://maps.google.com/maps?q=133%20Xu%C3%A2n%20Th%E1%BB%A7y,%20C%E1%BA%A7u%20Gi%E1%BA%A5y,%20H%C3%A0%20N%E1%BB%99i&t=&z=15&ie=UTF8&iwloc=&output=embed" 
          width="100%" 
          height="100%" 
          style={{ border: 0 }} 
          allowFullScreen="" 
          loading="lazy" 
          referrerPolicy="no-referrer-when-downgrade"
          title="Google Map"
        ></iframe>
      </motion.section>

    </div>
  );
}
