from rest_framework import serializers
from .models import DiaFiscal, RegraAutomacao


class RegraAutomacaoSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegraAutomacao
        fields = '__all__'
        read_only_fields = ('empresa',)


class DiaFiscalSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiaFiscal
        fields = '__all__'
        read_only_fields = ('empresa',)