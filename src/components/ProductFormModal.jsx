import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  TextInput,
  Textarea,
  NumberInput,
  Select,
  Button,
  Stack,
  Switch,
  Group,
  ThemeIcon,
  Text,
  Box,
  FileInput,
  Alert,
  Image,
} from '@mantine/core';
import { IconPackage, IconPhoto, IconAlertCircle } from '@tabler/icons-react';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../config/firebase';
import { useProductStore } from '../store/useProductStore';
import { LABORATORIES, CATEGORIES } from '../config/catalog';

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;
const DEFAULT_IMAGE =
  'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?fit=max&w=800&q=80';

function fileExtension(name) {
  const ext = (name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  return ext.slice(0, 8) || 'jpg';
}

function getStoredImagePath(url) {
  try {
    const marker = '/o/';
    const index = url.indexOf(marker);
    if (index === -1) return null;
    const path = decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
    return path.startsWith('products/') ? path : null;
  } catch {
    return null;
  }
}

function ProductForm({ productToEdit, onClose }) {
  const { addProduct, updateProduct } = useProductStore();

  const [name, setName] = useState(productToEdit?.name || '');
  const [laboratory, setLaboratory] = useState(productToEdit?.laboratory || LABORATORIES[0]);
  const [category, setCategory] = useState(productToEdit?.category || CATEGORIES[0]);
  const [price, setPrice] = useState(productToEdit?.price ?? 0);
  const [stock, setStock] = useState(productToEdit?.stock ?? 10);
  const [image, setImage] = useState(productToEdit?.image || '');
  const [description, setDescription] = useState(productToEdit?.description || '');
  const [active, setActive] = useState(productToEdit?.active ?? true);

  const [imageFile, setImageFile] = useState(null);
  const [imageError, setImageError] = useState('');
  const [formError, setFormError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const previewUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : ''),
    [imageFile]
  );

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  const handleImageChange = (file) => {
    if (!file) {
      setImageFile(null);
      setImageError('');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setImageFile(null);
      setImageError('Selecciona un archivo de imagen (JPG, PNG o WebP).');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setImageFile(null);
      setImageError('La imagen debe pesar menos de 3 MB.');
      return;
    }
    setImageFile(file);
    setImageError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (imageError) return;

    setFormError('');
    setSaving(true);
    try {
      let imageUrl = image.trim() || DEFAULT_IMAGE;
      const previousPath = productToEdit ? getStoredImagePath(productToEdit.image || '') : null;

      if (imageFile) {
        setUploading(true);
        const id =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const imageRef = ref(storage, `products/${id}.${fileExtension(imageFile.name)}`);
        await uploadBytes(imageRef, imageFile, { contentType: imageFile.type });
        imageUrl = await getDownloadURL(imageRef);
      }

      const payload = {
        name: name.trim(),
        laboratory,
        category,
        price,
        stock,
        image: imageUrl,
        description: description.trim(),
        active,
      };

      if (productToEdit) {
        await updateProduct(productToEdit.id, payload);
      } else {
        await addProduct(payload);
      }

      if (imageFile && previousPath) {
        await deleteObject(ref(storage, previousPath)).catch(() => {});
      }
      onClose();
    } catch (err) {
      setFormError(err?.message || 'No se pudo guardar el producto. Inténtalo de nuevo.');
    } finally {
      setUploading(false);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack>
        <TextInput
          label="Nombre del producto"
          placeholder="Ej. Colágeno Hidrolizado + Vitamina C"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Group grow>
          <Select
            label="Laboratorio"
            placeholder="Selecciona laboratorio"
            data={LABORATORIES}
            value={laboratory}
            onChange={setLaboratory}
            searchable
            required
          />

          <Select
            label="Categoría"
            placeholder="Selecciona categoría"
            data={CATEGORIES}
            value={category}
            onChange={setCategory}
            searchable
            required
          />
        </Group>

        <Group grow>
          <NumberInput
            label="Precio (USD)"
            min={0}
            decimalScale={2}
            prefix="$"
            value={price}
            onChange={setPrice}
            required
          />

          <NumberInput
            label="Stock disponible"
            min={0}
            allowDecimal={false}
            value={stock}
            onChange={setStock}
            required
          />
        </Group>

        <FileInput
          label="Subir imagen del producto"
          description="JPG, PNG o WebP · máximo 3 MB. Se guarda en Firebase Storage."
          placeholder="Seleccionar imagen"
          accept="image/png,image/jpeg,image/webp"
          leftSection={<IconPhoto size={16} />}
          value={imageFile}
          onChange={handleImageChange}
          error={imageError}
          disabled={uploading}
        />

        {(previewUrl || image) && (
          <Image
            src={previewUrl || image}
            h={140}
            w="100%"
            fit="contain"
            radius="md"
            alt="Vista previa de la imagen del producto"
            style={{ background: '#f3f7f2', border: '1px solid #e5ece3' }}
          />
        )}

        <TextInput
          label="URL de imagen (opcional)"
          description="Si subes un archivo, esta URL se ignora. También puedes pegar una URL externa."
          placeholder="https://..."
          value={image}
          onChange={(e) => setImage(e.target.value)}
          disabled={Boolean(imageFile)}
        />

        <Textarea
          label="Descripción y modo de uso"
          placeholder="Presentación, beneficios y posología..."
          minRows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />

        <Switch
          label="Producto visible en tienda"
          checked={active}
          onChange={(e) => setActive(e.currentTarget.checked)}
          color="teal"
        />

        {formError && (
          <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md" p="xs">
            <Text size="xs">{formError}</Text>
          </Alert>
        )}

        <Button
          type="submit"
          color="teal"
          variant="gradient"
          gradient={{ from: 'teal.7', to: 'green.5', deg: 120 }}
          loading={saving || uploading}
          disabled={Boolean(imageError)}
          fullWidth
          size="md"
          mt="xs"
        >
          {uploading
            ? 'Subiendo imagen...'
            : productToEdit
              ? 'Guardar cambios'
              : 'Publicar producto'}
        </Button>
      </Stack>
    </form>
  );
}

export default function ProductFormModal({ opened, onClose, productToEdit }) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="sm">
          <ThemeIcon size={38} radius="lg" variant="light" color="teal">
            <IconPackage size={20} />
          </ThemeIcon>
          <Box>
            <Text fw={800} size="md" lh={1.2}>
              {productToEdit ? 'Editar producto' : 'Nuevo producto'}
            </Text>
            <Text size="xs" c="dimmed" fw={500}>
              Selva Tropical · Catálogo
            </Text>
          </Box>
        </Group>
      }
      size="md"
      centered
      radius="xl"
    >
      <ProductForm
        key={productToEdit?.id || 'new'}
        productToEdit={productToEdit}
        onClose={onClose}
      />
    </Modal>
  );
}
