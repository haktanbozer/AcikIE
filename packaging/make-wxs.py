#!/usr/bin/env python3
"""dist/AcikIE içeriğinden wixl için MSI tanımı üretir: make-wxs.py <kaynak klasör> <sürüm>"""
import pathlib, sys, uuid
from xml.sax.saxutils import quoteattr as q

source, version = pathlib.Path(sys.argv[1]), sys.argv[2]
UPGRADE = "B5E0C1A4-5B0E-4E0D-9C63-6E8B7B1F4A21"  # Değişmez: yeni sürüm eskisinin yerine kurulur.
NAMESPACE = uuid.UUID("4b1d3c52-0f3a-4d0c-8a51-3d1f0a6f7c10")
HOSTS = ["com.acikie.host", "com.acikie.host64"]
ROOTS = [r"SOFTWARE\Google\Chrome\NativeMessagingHosts", r"SOFTWARE\Microsoft\Edge\NativeMessagingHosts"]

guid = lambda name: str(uuid.uuid5(NAMESPACE, name)).upper()
ident = lambda name: "f_" + uuid.uuid5(NAMESPACE, name).hex
components = []


def component(name, body):
    components.append(ident("c:" + name))
    return f'<Component Id="{components[-1]}" Guid="{guid(name)}" Win64="yes">{body}</Component>'


def cleanup(folder):
    """Windows Installer, betikle oluşturulmuş boş klasörleri kendiliğinden silmez. En derindeki önce gelmeli."""
    name = folder.relative_to(source).as_posix()
    depth = 9 - len(folder.relative_to(source).parts)
    return component("cleanup:" + name, f'<RemoveFolder Id="rm{depth}_{uuid.uuid5(NAMESPACE, name).hex[:8]}" On="uninstall"/>'
        f'<RegistryValue Root="HKLM" Key="SOFTWARE\\AcikIE\\Folders" Name={q(name)} Type="integer" Value="1" KeyPath="yes"/>')


def tree(folder, indent):
    out = []
    for path in sorted(folder.iterdir()):
        name = path.relative_to(source).as_posix()
        if path.is_dir():
            out.append(f'{indent}<Directory Id="{ident("d:" + name)}" Name={q(path.name)}>')
            out += tree(path, indent + "  ")
            out.append(f"{indent}</Directory>")
        else:
            out.append(indent + component(name, f'<File Id="{file_id(name)}" Name={q(path.name)} Source={q(str(path))} KeyPath="yes"/>'))
    out.append(indent + cleanup(folder))
    return out


def file_id(name):
    return "HostExe" if name == "AcikIE.Host.exe" else ident(name)


files = "\n".join(tree(source, " " * 10))
registry = "\n".join(" " * 10 + component(f"reg:{root}:{host}",
    f'<RegistryValue Root="HKLM" Key={q(root + chr(92) + host)} Type="string" Value="[INSTALLDIR]{host}.json" KeyPath="yes"/>')
    for root in ROOTS for host in HOSTS)
shortcut = component("shortcut",
    '<Shortcut Id="Guide" Name="AcikIE" Description="AcikIE kurulum adimlari ve yardim" Target="[INSTALLDIR]AcikIE.Host.exe" WorkingDirectory="INSTALLDIR"/>'
    '<RegistryValue Root="HKLM" Key="SOFTWARE\\AcikIE" Name="Version" Type="string" Value="' + version + '" KeyPath="yes"/>')
refs = "\n".join(f'      <ComponentRef Id="{c}"/>' for c in components)

print(f'''<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">
  <Product Id="*" UpgradeCode="{UPGRADE}" Name="AcikIE" Version="{version}" Manufacturer="AcikIE" Language="1055" Codepage="1254">
    <Package InstallerVersion="500" Compressed="yes" InstallScope="perMachine" SummaryCodepage="1254"
      Description="AcikIE {version}" Comments="Eski IE ve ActiveX sayfalarini Chrome, Edge ve Brave sekmesinde acar" Manufacturer="AcikIE"/>
    <Media Id="1" Cabinet="acikie.cab" EmbedCab="yes"/>
    <MajorUpgrade DowngradeErrorMessage="AcikIE'nin daha yeni bir sürümü zaten kurulu."/>
    <!-- Betikle (install.cmd) kurulmuş eski dosyaların da üzerine yaz. -->
    <Property Id="REINSTALLMODE" Value="amus"/>
    <Property Id="ARPURLINFOABOUT" Value="https://github.com/haktanbozer/AcikIE"/>
    <Property Id="ARPHELPLINK" Value="https://github.com/haktanbozer/AcikIE/issues"/>
    <Property Id="ARPNOMODIFY" Value="1"/>
    <Directory Id="TARGETDIR" Name="SourceDir">
      <Directory Id="ProgramFilesFolder">
        <Directory Id="INSTALLDIR" Name="AcikIE">
{files}
{registry}
        </Directory>
      </Directory>
      <Directory Id="ProgramMenuFolder">
          {shortcut}
      </Directory>
    </Directory>
    <Feature Id="Main" Title="AcikIE" Level="1">
{refs}
    </Feature>
    <!-- Kurulumdan sonra son adımı (eklentiyi tarayıcıya ekleme) gösteren sayfayı aç; sessiz kurulumda açma. -->
    <CustomAction Id="OpenGuide" FileKey="HostExe" ExeCommand="--guide" Return="asyncNoWait" Impersonate="yes"/>
    <InstallExecuteSequence>
      <Custom Action="OpenGuide" After="InstallFinalize">NOT REMOVE AND UILevel &gt; 3</Custom>
    </InstallExecuteSequence>
  </Product>
</Wix>''')
