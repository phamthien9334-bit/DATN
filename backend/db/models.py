from sqlalchemy import Column, Integer, String, Text, DateTime, func
from db.database import Base

class SearchCache(Base):
    __tablename__ = "search_cache"
    query = Column(String, primary_key=True, index=True)
    results_json = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class GeneSummaryCache(Base):
    __tablename__ = "gene_summary_cache"
    uid = Column(String, primary_key=True, index=True)
    data_json = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class GeneFastaCache(Base):
    __tablename__ = "gene_fasta_cache"
    uid = Column(String, primary_key=True, index=True)
    fasta_text = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class GeneLiteratureCache(Base):
    __tablename__ = "gene_literature_cache"
    query = Column(String, primary_key=True, index=True)
    data_json = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class GeneNetworkCache(Base):
    __tablename__ = "gene_network_cache"
    query = Column(String, primary_key=True, index=True)
    data_json = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class GeneExpressionCache(Base):
    __tablename__ = "gene_expression_cache"
    query = Column(String, primary_key=True, index=True)
    data_json = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class GeneDomainsCache(Base):
    __tablename__ = "gene_domains_cache"
    uid = Column(String, primary_key=True, index=True)
    data_json = Column(Text, nullable=False)
    timestamp = Column(DateTime, server_default=func.now())

class ContactMessage(Base):
    __tablename__ = "contact_messages"
    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    email = Column(String, nullable=False)
    subject = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
